import { Response } from "express";
import { query } from "../config/database";
import { AuthRequest } from "../middleware/auth";
import {
  enrichRecordImages,
  enrichRecordListImages,
  isMinioReady,
  isDataUrl,
  uploadBase64Image,
} from "../config/minio";
import { config } from "../config";
import {
  MultimodalCandidateItemType,
  recognizeImageWithMultimodal,
} from "../services/multimodalClient";
import {
  appendCameraScope,
  getAccessibleCameraIds,
  isAdminUser,
} from "../services/accessScope";

const DEFAULT_LOCAL_CAMERA_NAME = "Local Browser Camera";
const DEFAULT_MOBILE_ITEM_TYPE = "手机";

const ensureLocalCamera = async (userId: number) => {
  const existingCamera = await query(
    `SELECT id, name, location, location_desc
       FROM cameras
      WHERE name = $1
      ORDER BY id ASC
      LIMIT 1`,
    [DEFAULT_LOCAL_CAMERA_NAME],
  );

  if (existingCamera.rows.length > 0) {
    return existingCamera.rows[0];
  }

  const createdCamera = await query(
    `INSERT INTO cameras (name, rtsp_url, location, location_desc, status, is_enabled, created_by)
     VALUES ($1, $2, $3, $4, 'online', true, $5)
     RETURNING id, name, location, location_desc`,
    [
      DEFAULT_LOCAL_CAMERA_NAME,
      "local://browser-camera",
      "Local Device",
      "Browser-attached local camera",
      userId,
    ],
  );

  return createdCamera.rows[0];
};

const ensureItemTypeByName = async (name: string) => {
  const existingType = await query(
    `SELECT id, name, icon, color
       FROM item_types
      WHERE name = $1
      LIMIT 1`,
    [name],
  );

  if (existingType.rows.length > 0) {
    return existingType.rows[0];
  }

  const createdType = await query(
    `INSERT INTO item_types (name, icon, color, description, is_active)
     VALUES ($1, $2, $3, $4, true)
     RETURNING id, name, icon, color`,
    [name, "mobile", "#10b981", `${name}类物品`],
  );

  return createdType.rows[0];
};

interface AutoDetectRuleCandidate extends MultimodalCandidateItemType {
  promptHint?: string | null;
  excludeHint?: string | null;
  confidenceThreshold?: number | null;
  mappedItemTypeId: number;
  mappedItemTypeName: string;
}

const getEnabledAutoDetectRules = async (): Promise<
  AutoDetectRuleCandidate[]
> => {
  const result = await query(
    `SELECT
        adr.id,
        adr.display_name AS name,
        adr.prompt_hint AS "promptHint",
        adr.exclude_hint AS "excludeHint",
        adr.confidence_threshold AS "confidenceThreshold",
        adr.sort_order,
        it.id AS "mappedItemTypeId",
        it.name AS "mappedItemTypeName",
        it.icon,
        it.color
       FROM auto_detect_rules adr
       JOIN item_types it ON adr.item_type_id = it.id
      WHERE adr.enabled = true
      ORDER BY adr.sort_order ASC, adr.id ASC`,
  );

  return result.rows;
};

const normalizeDetectedConfidence = (value?: number | null) => {
  const numericValue = Number(value);

  if (Number.isNaN(numericValue)) {
    return 0.7;
  }

  if (numericValue < 0) {
    return 0;
  }

  if (numericValue > 1) {
    return 1;
  }

  return Number(numericValue.toFixed(4));
};

const buildDetectedLocation = (
  record: any,
  suggestedLocation?: string | null,
) => {
  const cameraLocation =
    record.camera_location || record.camera_location_desc || "";
  const trimmedSuggestedLocation =
    typeof suggestedLocation === "string" ? suggestedLocation.trim() : "";

  if (trimmedSuggestedLocation) {
    if (cameraLocation && !trimmedSuggestedLocation.includes(cameraLocation)) {
      return `${cameraLocation}，${trimmedSuggestedLocation}`;
    }

    return trimmedSuggestedLocation;
  }

  return record.location_desc || cameraLocation || "Auto detected from record";
};

const getAccessibleItemRecordDetail = async (req: AuthRequest, id: number) => {
  const accessibleCameraIds = await getAccessibleCameraIds(req.user!);
  const params: any[] = [id];
  let permissionClause = "";

  if (!isAdminUser(req.user!) && accessibleCameraIds !== null) {
    if (accessibleCameraIds.length === 0) {
      return null;
    }

    params.push(accessibleCameraIds);
    permissionClause = ` AND ir.camera_id = ANY($${params.length})`;
  }

  const result = await query(
    `SELECT ir.*, c.name as camera_name, c.location as camera_location, c.location_desc as camera_location_desc,
            it.name as item_type_name, it.icon as item_type_icon, it.color as item_type_color
       FROM item_records ir
       LEFT JOIN cameras c ON ir.camera_id = c.id
       LEFT JOIN item_types it ON ir.item_type_id = it.id
      WHERE ir.id = $1${permissionClause}
      LIMIT 1`,
    params,
  );

  return result.rows[0] || null;
};

const buildRedetectCurrent = (record: any) => ({
  id: record.id,
  itemTypeId: record.item_type_id,
  itemTypeName: record.item_type_name,
  itemName: record.item_name || record.item_type_name,
  locationDesc: record.location_desc || "",
  confidence: Number(record.confidence || 0),
});

const buildRedetectDiff = (
  current: ReturnType<typeof buildRedetectCurrent>,
  proposed: {
    itemTypeId: number;
    itemTypeName: string;
    itemName: string;
    locationDesc: string;
    confidence: number;
  },
) => {
  const changes: Array<{
    field: "item_type_name" | "item_name" | "location_desc" | "confidence";
    label: string;
    before: string;
    after: string;
  }> = [];

  if (current.itemTypeName !== proposed.itemTypeName) {
    changes.push({
      field: "item_type_name",
      label: "物品类型",
      before: current.itemTypeName,
      after: proposed.itemTypeName,
    });
  }

  if ((current.itemName || "") !== (proposed.itemName || "")) {
    changes.push({
      field: "item_name",
      label: "物品名称",
      before: current.itemName || "-",
      after: proposed.itemName || "-",
    });
  }

  if ((current.locationDesc || "") !== (proposed.locationDesc || "")) {
    changes.push({
      field: "location_desc",
      label: "位置描述",
      before: current.locationDesc || "-",
      after: proposed.locationDesc || "-",
    });
  }

  const currentConfidence = Number(current.confidence || 0).toFixed(2);
  const proposedConfidence = Number(proposed.confidence || 0).toFixed(2);
  if (currentConfidence !== proposedConfidence) {
    changes.push({
      field: "confidence",
      label: "置信度",
      before: currentConfidence,
      after: proposedConfidence,
    });
  }

  return changes;
};

export const getItemRecords = async (req: AuthRequest, res: Response) => {
  try {
    const {
      page = 1,
      pageSize = 20,
      camera_id,
      item_type_id,
      start_date,
      end_date,
      search,
    } = req.query;

    const offset = (Number(page) - 1) * Number(pageSize);
    const accessibleCameraIds = await getAccessibleCameraIds(req.user!);
    const whereConditions: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;

    if (camera_id) {
      whereConditions.push(`ir.camera_id = $${paramIndex++}`);
      params.push(camera_id);
    }
    if (item_type_id) {
      whereConditions.push(`ir.item_type_id = $${paramIndex++}`);
      params.push(item_type_id);
    }
    if (start_date) {
      whereConditions.push(`ir.recognized_at >= $${paramIndex++}`);
      params.push(start_date);
    }
    if (end_date) {
      whereConditions.push(`ir.recognized_at <= $${paramIndex++}`);
      params.push(end_date);
    }
    if (search) {
      whereConditions.push(
        `(ir.item_name ILIKE $${paramIndex} OR ir.location_desc ILIKE $${paramIndex})`,
      );
      params.push(`%${search}%`);
      paramIndex++;
    }

    paramIndex = appendCameraScope(
      req.user!,
      "ir.camera_id",
      whereConditions,
      params,
      paramIndex,
      accessibleCameraIds,
    );

    const whereClause =
      whereConditions.length > 0
        ? `WHERE ${whereConditions.join(" AND ")}`
        : "";

    const countResult = await query(
      `SELECT COUNT(*)
         FROM item_records ir
         ${whereClause}`,
      params,
    );
    const total = parseInt(countResult.rows[0].count, 10);

    params.push(Number(pageSize));
    params.push(offset);
    const result = await query(
      `SELECT ir.*, c.name as camera_name, c.location as camera_location,
              it.name as item_type_name, it.icon as item_type_icon, it.color as item_type_color
         FROM item_records ir
         LEFT JOIN cameras c ON ir.camera_id = c.id
         LEFT JOIN item_types it ON ir.item_type_id = it.id
         ${whereClause}
         ORDER BY ir.recognized_at DESC
         LIMIT $${paramIndex++} OFFSET $${paramIndex}`,
      params,
    );

    const recordsWithImages = await enrichRecordListImages(result.rows);

    res.json({
      success: true,
      data: {
        data: recordsWithImages,
        total,
        page: Number(page),
        pageSize: Number(pageSize),
        totalPages: Math.ceil(total / Number(pageSize)),
      },
    });
  } catch (error) {
    console.error("Get item records error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to fetch item records" });
  }
};

export const getItemRecordById = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const accessibleCameraIds = await getAccessibleCameraIds(req.user!);
    const params: any[] = [id];
    let permissionClause = "";

    if (!isAdminUser(req.user!) && accessibleCameraIds !== null) {
      if (accessibleCameraIds.length === 0) {
        return res
          .status(404)
          .json({ success: false, error: "Record not found" });
      }

      params.push(accessibleCameraIds);
      permissionClause = ` AND ir.camera_id = ANY($${params.length})`;
    }

    const result = await query(
      `SELECT ir.*, c.name as camera_name, c.location as camera_location,
              it.name as item_type_name, it.icon as item_type_icon, it.color as item_type_color
         FROM item_records ir
         LEFT JOIN cameras c ON ir.camera_id = c.id
         LEFT JOIN item_types it ON ir.item_type_id = it.id
        WHERE ir.id = $1${permissionClause}`,
      params,
    );

    if (result.rows.length === 0) {
      return res
        .status(404)
        .json({ success: false, error: "Record not found" });
    }

    const record = await enrichRecordImages(result.rows[0]);
    res.json({ success: true, data: record });
  } catch (error) {
    console.error("Get item record error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to fetch item record" });
  }
};

export const createItemRecord = async (req: AuthRequest, res: Response) => {
  try {
    const {
      camera_id,
      item_type_id,
      item_name,
      location_desc,
      image_path,
      thumbnail_path,
      confidence,
      bbox_x,
      bbox_y,
      bbox_width,
      bbox_height,
    } = req.body;

    if (
      !camera_id ||
      !item_type_id ||
      confidence === undefined ||
      confidence === null
    ) {
      return res
        .status(400)
        .json({ success: false, error: "Missing required fields" });
    }

    if (
      (!isMinioReady() &&
        typeof image_path === "string" &&
        isDataUrl(image_path)) ||
      (!isMinioReady() &&
        typeof thumbnail_path === "string" &&
        isDataUrl(thumbnail_path))
    ) {
      return res.status(503).json({
        success: false,
        error:
          "Object storage is unavailable, image upload is temporarily disabled",
      });
    }

    const finalImagePath =
      typeof image_path === "string" && isDataUrl(image_path)
        ? await uploadBase64Image(image_path, "records/original")
        : image_path;
    const finalThumbnailPath =
      typeof thumbnail_path === "string" && isDataUrl(thumbnail_path)
        ? await uploadBase64Image(thumbnail_path, "records/thumbnail")
        : thumbnail_path;

    const result = await query(
      `INSERT INTO item_records (
         camera_id, item_type_id, item_name, location_desc,
         image_path, thumbnail_path, confidence, bbox_x, bbox_y, bbox_width, bbox_height, source_capture_id
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING *`,
      [
        camera_id,
        item_type_id,
        item_name,
        location_desc,
        finalImagePath,
        finalThumbnailPath,
        confidence,
        bbox_x,
        bbox_y,
        bbox_width,
        bbox_height,
        req.body.source_capture_id || null,
      ],
    );

    const record = await enrichRecordImages(result.rows[0]);
    res.status(201).json({ success: true, data: record });
  } catch (error) {
    console.error("Create item record error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to create item record" });
  }
};

export const createLocalMobileRecord = async (
  req: AuthRequest,
  res: Response,
) => {
  try {
    const { location_desc, image_path, confidence, item_name } = req.body;

    if (!req.user) {
      return res
        .status(401)
        .json({ success: false, error: "Missing auth context" });
    }

    if (!location_desc || !image_path) {
      return res
        .status(400)
        .json({ success: false, error: "Missing location or image" });
    }

    if (
      !isMinioReady() &&
      typeof image_path === "string" &&
      isDataUrl(image_path)
    ) {
      return res.status(503).json({
        success: false,
        error:
          "Object storage is unavailable, screenshot upload is temporarily disabled",
      });
    }

    const camera = await ensureLocalCamera(req.user.id);
    const itemType = await ensureItemTypeByName(DEFAULT_MOBILE_ITEM_TYPE);
    const finalConfidence =
      typeof confidence === "number" && confidence > 0 ? confidence : 0.92;
    const finalImagePath =
      typeof image_path === "string" && isDataUrl(image_path)
        ? await uploadBase64Image(image_path, "records/original")
        : image_path;

    const result = await query(
      `INSERT INTO item_records (
         camera_id, item_type_id, item_name, location_desc,
         image_path, thumbnail_path, confidence
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        camera.id,
        itemType.id,
        item_name || DEFAULT_MOBILE_ITEM_TYPE,
        location_desc,
        finalImagePath,
        finalImagePath,
        finalConfidence,
      ],
    );

    const record = await query(
      `SELECT ir.*, c.name as camera_name, c.location as camera_location,
              it.name as item_type_name, it.icon as item_type_icon, it.color as item_type_color
         FROM item_records ir
         LEFT JOIN cameras c ON ir.camera_id = c.id
         LEFT JOIN item_types it ON ir.item_type_id = it.id
        WHERE ir.id = $1`,
      [result.rows[0].id],
    );

    const recordWithImages = await enrichRecordImages(record.rows[0]);
    res.status(201).json({ success: true, data: recordWithImages });
  } catch (error) {
    console.error("Create local mobile record error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to create local mobile record" });
  }
};

export const getLatestItemLocation = async (
  req: AuthRequest,
  res: Response,
) => {
  try {
    const { item_type_name = DEFAULT_MOBILE_ITEM_TYPE, item_name } = req.query;
    const accessibleCameraIds = await getAccessibleCameraIds(req.user!);
    const params: any[] = [];
    const whereConditions: string[] = [];

    if (item_type_name) {
      params.push(String(item_type_name));
      whereConditions.push(`it.name = $${params.length}`);
    }

    if (item_name) {
      params.push(`%${String(item_name)}%`);
      whereConditions.push(`ir.item_name ILIKE $${params.length}`);
    }

    appendCameraScope(
      req.user!,
      "ir.camera_id",
      whereConditions,
      params,
      params.length + 1,
      accessibleCameraIds,
    );

    const whereClause =
      whereConditions.length > 0
        ? `WHERE ${whereConditions.join(" AND ")}`
        : "";

    const result = await query(
      `SELECT ir.id, ir.item_name, ir.location_desc, ir.image_path, ir.thumbnail_path,
              ir.confidence, ir.recognized_at, ir.bbox_x, ir.bbox_y, ir.bbox_width, ir.bbox_height,
              c.id as camera_id, c.name as camera_name,
              c.location as camera_location, it.id as item_type_id, it.name as item_type_name,
              it.icon as item_type_icon, it.color as item_type_color
         FROM item_records ir
         LEFT JOIN cameras c ON ir.camera_id = c.id
         LEFT JOIN item_types it ON ir.item_type_id = it.id
         ${whereClause}
         ORDER BY ir.recognized_at DESC
         LIMIT 1`,
      params,
    );

    const latestRecord = result.rows[0]
      ? await enrichRecordImages(result.rows[0])
      : null;
    res.json({ success: true, data: latestRecord });
  } catch (error) {
    console.error("Get latest item location error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to fetch latest item location" });
  }
};

export const previewRedetectItemRecord = async (
  req: AuthRequest,
  res: Response,
) => {
  try {
    const id = Number(req.params.id);

    if (!id) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid record id" });
    }

    const record = await getAccessibleItemRecordDetail(req, id);
    if (!record) {
      return res
        .status(404)
        .json({ success: false, error: "Record not found" });
    }

    const enrichedRecord = await enrichRecordImages(record);
    const imageUrl = enrichedRecord.image_path || enrichedRecord.thumbnail_path;
    if (!imageUrl) {
      return res
        .status(400)
        .json({ success: false, error: "Record image is unavailable" });
    }

    if (!config.multimodal.enabled) {
      return res.status(503).json({
        success: false,
        error: "Multimodal recognition is disabled",
      });
    }

    const enabledRules = await getEnabledAutoDetectRules();
    if (enabledRules.length === 0) {
      return res.status(400).json({
        success: false,
        error: "No enabled auto detect rules configured",
      });
    }

    const analysis = await recognizeImageWithMultimodal({
      imageUrl,
      candidateItemTypes: enabledRules,
      captureContext: {
        cameraName: record.camera_name,
        cameraLocation: record.camera_location,
        cameraLocationDesc: record.camera_location_desc,
        capturedAt: record.recognized_at,
      },
    });

    const current = buildRedetectCurrent(record);

    if (!analysis.matched || !analysis.itemTypeName) {
      return res.json({
        success: true,
        data: {
          matched: false,
          current,
          reason: analysis.reason || "No target detected",
        },
      });
    }

    const matchedRule = enabledRules.find(
      (item) => item.name === analysis.itemTypeName,
    );
    if (!matchedRule) {
      return res.json({
        success: true,
        data: {
          matched: false,
          current,
          reason: "Model returned an unsupported auto detect rule",
        },
      });
    }

    const confidence = normalizeDetectedConfidence(analysis.confidence);
    if (
      typeof matchedRule.confidenceThreshold === "number" &&
      confidence < matchedRule.confidenceThreshold
    ) {
      return res.json({
        success: true,
        data: {
          matched: false,
          current,
          reason: "Confidence below configured threshold",
        },
      });
    }

    const proposed = {
      ruleName: matchedRule.name,
      itemTypeId: matchedRule.mappedItemTypeId,
      itemTypeName: matchedRule.mappedItemTypeName,
      itemName: analysis.itemName || matchedRule.mappedItemTypeName,
      locationDesc: buildDetectedLocation(record, analysis.locationDesc),
      confidence,
      reason: analysis.reason || "",
    };

    const changes = buildRedetectDiff(current, proposed);

    res.json({
      success: true,
      data: {
        matched: true,
        current,
        proposed,
        changes,
        hasChanges: changes.length > 0,
      },
    });
  } catch (error: any) {
    if (
      typeof error?.message === "string" &&
      (error.message.includes("MULTIMODAL_API_KEY") ||
        error.message.includes("Unsupported multimodal provider") ||
        error.message.includes("Multimodal recognition is disabled"))
    ) {
      return res.status(503).json({
        success: false,
        error: error.message,
      });
    }

    if (
      typeof error?.message === "string" &&
      (error.message.includes("速率限制") ||
        error.message.toLowerCase().includes("rate limit") ||
        error.message.toLowerCase().includes("too many requests"))
    ) {
      return res.status(429).json({
        success: false,
        error: error.message,
      });
    }

    if (
      typeof error?.message === "string" &&
      (error.message.includes("Authentication failed") ||
        error.message.includes("Invalid token") ||
        error.message.toLowerCase().includes("api key") ||
        error.message.toLowerCase().includes("token is supplied"))
    ) {
      return res.status(503).json({
        success: false,
        error: error.message,
      });
    }

    console.error("Preview redetect item record error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to preview redetect record" });
  }
};

export const applyRedetectItemRecord = async (
  req: AuthRequest,
  res: Response,
) => {
  try {
    const id = Number(req.params.id);
    const { itemTypeId, itemName, locationDesc, confidence } = req.body || {};

    if (!id || !itemTypeId) {
      return res
        .status(400)
        .json({ success: false, error: "Missing re-detect payload" });
    }

    const normalizedConfidence = normalizeDetectedConfidence(confidence);
    const record = await getAccessibleItemRecordDetail(req, id);
    if (!record) {
      return res
        .status(404)
        .json({ success: false, error: "Record not found" });
    }

    const targetItemType = await query(
      `SELECT id, name
         FROM item_types
        WHERE id = $1 AND is_active = true
        LIMIT 1`,
      [Number(itemTypeId)],
    );
    if (targetItemType.rows.length === 0) {
      return res.status(409).json({
        success: false,
        error: "The selected item type is no longer available",
      });
    }

    await query(
      `UPDATE item_records
          SET item_type_id = $1,
              item_name = $2,
              location_desc = $3,
              confidence = $4,
              bbox_x = NULL,
              bbox_y = NULL,
              bbox_width = NULL,
              bbox_height = NULL,
              is_verified = true
        WHERE id = $5`,
      [
        Number(itemTypeId),
        typeof itemName === "string" && itemName.trim()
          ? itemName.trim()
          : targetItemType.rows[0].name,
        typeof locationDesc === "string" && locationDesc.trim()
          ? locationDesc.trim()
          : buildDetectedLocation(record),
        normalizedConfidence,
        id,
      ],
    );

    const updatedRecord = await getAccessibleItemRecordDetail(req, id);
    res.json({
      success: true,
      data: updatedRecord ? await enrichRecordImages(updatedRecord) : null,
    });
  } catch (error) {
    console.error("Apply redetect item record error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to apply redetect record" });
  }
};

export const deleteItemRecord = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const result = await query(
      "DELETE FROM item_records WHERE id = $1 RETURNING id",
      [id],
    );

    if (result.rows.length === 0) {
      return res
        .status(404)
        .json({ success: false, error: "Record not found" });
    }

    res.json({ success: true, message: "Record deleted" });
  } catch (error) {
    console.error("Delete item record error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to delete item record" });
  }
};

export const getItemTypes = async (req: AuthRequest, res: Response) => {
  try {
    const result = await query(
      "SELECT * FROM item_types WHERE is_active = true ORDER BY name",
    );

    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error("Get item types error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to fetch item types" });
  }
};

export const createItemType = async (req: AuthRequest, res: Response) => {
  try {
    const { name, icon, color, description } = req.body;

    if (!name) {
      return res
        .status(400)
        .json({ success: false, error: "Missing type name" });
    }

    const result = await query(
      `INSERT INTO item_types (name, icon, color, description)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [name, icon, color, description],
    );

    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (error: any) {
    if (error.code === "23505") {
      return res
        .status(400)
        .json({ success: false, error: "Item type already exists" });
    }
    console.error("Create item type error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to create item type" });
  }
};

export const exportItemRecords = async (req: AuthRequest, res: Response) => {
  try {
    const {
      start_date,
      end_date,
      camera_id,
      item_type_id,
      format = "csv",
    } = req.query;

    const accessibleCameraIds = await getAccessibleCameraIds(req.user!);
    const whereConditions: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;

    if (camera_id) {
      whereConditions.push(`ir.camera_id = $${paramIndex++}`);
      params.push(camera_id);
    }
    if (item_type_id) {
      whereConditions.push(`ir.item_type_id = $${paramIndex++}`);
      params.push(item_type_id);
    }
    if (start_date) {
      whereConditions.push(`ir.recognized_at >= $${paramIndex++}`);
      params.push(start_date);
    }
    if (end_date) {
      whereConditions.push(`ir.recognized_at <= $${paramIndex++}`);
      params.push(end_date);
    }

    paramIndex = appendCameraScope(
      req.user!,
      "ir.camera_id",
      whereConditions,
      params,
      paramIndex,
      accessibleCameraIds,
    );

    const whereClause =
      whereConditions.length > 0
        ? `WHERE ${whereConditions.join(" AND ")}`
        : "";

    const result = await query(
      `SELECT ir.id, c.name as camera_name, it.name as item_type_name,
              ir.item_name, ir.location_desc, ir.confidence, ir.recognized_at
         FROM item_records ir
         LEFT JOIN cameras c ON ir.camera_id = c.id
         LEFT JOIN item_types it ON ir.item_type_id = it.id
         ${whereClause}
         ORDER BY ir.recognized_at DESC`,
      params,
    );

    if (format === "xlsx") {
      const ExcelJS = require("exceljs");
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet("识别记录");

      worksheet.columns = [
        { header: "ID", key: "id", width: 10 },
        { header: "摄像头", key: "camera_name", width: 20 },
        { header: "物品类型", key: "item_type_name", width: 15 },
        { header: "物品名称", key: "item_name", width: 20 },
        { header: "位置描述", key: "location_desc", width: 30 },
        { header: "置信度", key: "confidence", width: 10 },
        { header: "识别时间", key: "recognized_at", width: 20 },
      ];

      worksheet.addRows(result.rows);

      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      res.setHeader(
        "Content-Disposition",
        "attachment; filename=item_records.xlsx",
      );

      await workbook.xlsx.write(res);
      return;
    }

    const headers = ["ID,摄像头,物品类型,物品名称,位置描述,置信度,识别时间"];
    const rows = result.rows.map(
      (row: any) =>
        `${row.id},"${row.camera_name}","${row.item_type_name}","${row.item_name || ""}","${row.location_desc || ""}",${row.confidence},"${row.recognized_at}"`,
    );

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=item_records.csv",
    );
    res.send("\ufeff" + headers.concat(rows).join("\n"));
  } catch (error) {
    console.error("Export item records error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to export item records" });
  }
};
