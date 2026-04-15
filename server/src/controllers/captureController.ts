import { Response } from "express";
import { query, withTransaction } from "../config/database";
import { AuthRequest } from "../middleware/auth";
import {
  appendCameraScope,
  getAccessibleCameraIds,
  isAdminUser,
} from "../services/accessScope";
import {
  enrichRecordImages,
  enrichRecordListImages,
  isDataUrl,
  isMinioReady,
  uploadBase64Image,
} from "../config/minio";
import { config } from "../config";
import { detectImage } from "../services/detectorClient";
import {
  MultimodalCandidateItemType,
  recognizeImageWithMultimodal,
} from "../services/multimodalClient";

const LOCAL_USB_CAMERA_NAME = "Local USB Camera";
const LOCAL_USB_CAMERA_URL = "local://usb-camera";
const DETECTOR_LABEL_MAP: Record<
  string,
  { itemTypeName: string; itemName: string }
> = {
  "cell phone": {
    itemTypeName: "手机",
    itemName: "手机",
  },
};

const ensureLocalUsbCamera = async (userId: number) => {
  const existingCamera = await query(
    `SELECT id
       FROM cameras
      WHERE rtsp_url = $1
      ORDER BY id ASC
      LIMIT 1`,
    [LOCAL_USB_CAMERA_URL],
  );

  if (existingCamera.rows.length > 0) {
    return existingCamera.rows[0];
  }

  const createdCamera = await query(
    `INSERT INTO cameras (name, rtsp_url, location, location_desc, status, is_enabled, created_by)
     VALUES ($1, $2, $3, $4, 'online', true, $5)
     RETURNING id`,
    [
      LOCAL_USB_CAMERA_NAME,
      LOCAL_USB_CAMERA_URL,
      "Local Device",
      "Browser-attached USB camera auto capture source",
      userId,
    ],
  );

  return createdCamera.rows[0];
};

const createCaptureRecord = async ({
  cameraId,
  imagePath,
  captureMode,
  capturedAt,
}: {
  cameraId: number;
  imagePath: string;
  captureMode: string;
  capturedAt?: string;
}) => {
  const finalImagePath =
    typeof imagePath === "string" && isDataUrl(imagePath)
      ? await uploadBase64Image(imagePath, "captures/original")
      : imagePath;

  const result = await query(
    `INSERT INTO camera_captures (camera_id, capture_mode, image_path, thumbnail_path, captured_at)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [
      cameraId,
      captureMode,
      finalImagePath,
      finalImagePath,
      capturedAt || new Date().toISOString(),
    ],
  );

  return enrichRecordImages(result.rows[0]);
};

const assertCameraAccessible = async (req: AuthRequest, cameraId: number) => {
  const accessibleCameraIds = await getAccessibleCameraIds(req.user!);

  if (
    !isAdminUser(req.user!) &&
    accessibleCameraIds !== null &&
    !accessibleCameraIds.includes(cameraId)
  ) {
    return false;
  }

  return true;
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
    [name, "scan", "#2563eb", `${name} detection item`],
  );

  return createdType.rows[0];
};

const getLinkedRecord = async (itemRecordId: number) => {
  const result = await query(
    `SELECT ir.*, c.name as camera_name, c.location as camera_location,
            it.name as item_type_name, it.icon as item_type_icon, it.color as item_type_color
       FROM item_records ir
       LEFT JOIN cameras c ON ir.camera_id = c.id
       LEFT JOIN item_types it ON ir.item_type_id = it.id
      WHERE ir.id = $1`,
    [itemRecordId],
  );

  return result.rows[0] || null;
};

interface AutoDetectRuleCandidate extends MultimodalCandidateItemType {
  promptHint?: string | null;
  excludeHint?: string | null;
  confidenceThreshold?: number | null;
  mappedItemTypeId: number;
  mappedItemTypeName: string;
}

interface CaptureDetectProposal {
  ruleName?: string;
  itemTypeId: number;
  itemTypeName: string;
  itemName: string;
  locationDesc: string;
  confidence: number;
  reason?: string;
  promptHint?: string | null;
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

const normalizePromptHint = (value?: unknown) => {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed ? trimmed : null;
};

const getActiveItemTypeById = async (itemTypeId: number) => {
  const result = await query(
    `SELECT id, name, icon, color
       FROM item_types
      WHERE id = $1 AND is_active = true
      LIMIT 1`,
    [itemTypeId],
  );

  return result.rows[0] || null;
};

const updateCaptureDetectionState = async ({
  captureId,
  status,
  message,
  promptHint,
}: {
  captureId: number;
  status: "pending" | "failed" | "recognized";
  message?: string | null;
  promptHint?: string | null;
}) => {
  const sets = [`detect_status = $1`, `detect_message = $2`];
  const params: any[] = [status, message ?? null];

  if (promptHint !== undefined) {
    sets.push(`manual_prompt_hint = $3`);
    params.push(promptHint);
  }

  params.push(captureId);

  await query(
    `UPDATE camera_captures
        SET ${sets.join(", ")}
      WHERE id = $${params.length}`,
    params,
  );
};

const buildDetectedLocation = (
  capture: any,
  suggestedLocation?: string | null,
) => {
  const cameraLocation =
    capture.camera_location || capture.camera_location_desc || "";
  const trimmedSuggestedLocation =
    typeof suggestedLocation === "string" ? suggestedLocation.trim() : "";

  if (trimmedSuggestedLocation) {
    if (cameraLocation && !trimmedSuggestedLocation.includes(cameraLocation)) {
      return `${cameraLocation}，${trimmedSuggestedLocation}`;
    }

    return trimmedSuggestedLocation;
  }

  return cameraLocation || "Auto detected from capture";
};

const createDetectedRecordForCapture = async ({
  capture,
  itemType,
  itemName,
  locationDesc,
  confidence,
  bbox,
}: {
  capture: any;
  itemType: {
    id: number;
    name: string;
    icon?: string | null;
    color?: string | null;
  };
  itemName: string;
  locationDesc: string;
  confidence: number;
  bbox?: {
    x: number;
    y: number;
    width: number;
    height: number;
  } | null;
}) => {
  const dedupThreshold = new Date(
    new Date(capture.captured_at).getTime() -
      config.detector.dedupWindowSeconds * 1000,
  ).toISOString();

  const duplicateResult = await query(
    `SELECT ir.id
       FROM item_records ir
      WHERE ir.camera_id = $1
        AND ir.item_type_id = $2
        AND ir.recognized_at >= $3
      ORDER BY ir.recognized_at DESC
      LIMIT 1`,
    [capture.camera_id, itemType.id, dedupThreshold],
  );

  if (duplicateResult.rows.length > 0) {
    const existingRecordId = duplicateResult.rows[0].id;
    await query(
      `UPDATE camera_captures
          SET item_record_id = $1,
              detect_status = 'recognized',
              detect_message = NULL
        WHERE id = $2`,
      [existingRecordId, capture.id],
    );

    const existingRecord = await getLinkedRecord(existingRecordId);

    return {
      deduplicated: true,
      record: existingRecord ? await enrichRecordImages(existingRecord) : null,
    };
  }

  const createdRecord = await withTransaction(async (client) => {
    const inserted = await client.query(
      `INSERT INTO item_records (
         camera_id, item_type_id, item_name, location_desc,
         image_path, thumbnail_path, confidence,
         bbox_x, bbox_y, bbox_width, bbox_height,
         recognized_at, is_verified, source_capture_id
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, true, $13)
       RETURNING id`,
      [
        capture.camera_id,
        itemType.id,
        itemName,
        locationDesc,
        capture.image_path,
        capture.thumbnail_path || capture.image_path,
        confidence,
        bbox?.x ?? null,
        bbox?.y ?? null,
        bbox?.width ?? null,
        bbox?.height ?? null,
        capture.captured_at,
        capture.id,
      ],
    );

    const recordId = inserted.rows[0].id;
    await client.query(
      `UPDATE camera_captures
          SET item_record_id = $1,
              detect_status = 'recognized',
              detect_message = NULL
        WHERE id = $2`,
      [recordId, capture.id],
    );

    const detailed = await client.query(
      `SELECT ir.*, c.name as camera_name, c.location as camera_location,
              it.name as item_type_name, it.icon as item_type_icon, it.color as item_type_color
         FROM item_records ir
         LEFT JOIN cameras c ON ir.camera_id = c.id
         LEFT JOIN item_types it ON ir.item_type_id = it.id
        WHERE ir.id = $1`,
      [recordId],
    );

    return detailed.rows[0];
  });

  return {
    deduplicated: false,
    record: await enrichRecordImages(createdRecord),
  };
};

const getCaptureWithAccess = async (req: AuthRequest, captureId: number) => {
  const captureResult = await query(
    `SELECT cc.*, c.name as camera_name, c.location as camera_location, c.location_desc as camera_location_desc
       FROM camera_captures cc
       LEFT JOIN cameras c ON cc.camera_id = c.id
      WHERE cc.id = $1`,
    [captureId],
  );

  if (captureResult.rows.length === 0) {
    return null;
  }

  const capture = captureResult.rows[0];
  const hasAccess = await assertCameraAccessible(req, capture.camera_id);
  if (!hasAccess) {
    return null;
  }

  return capture;
};

const buildPreviewFromMultimodal = async ({
  capture,
  promptHint,
  imageUrl,
}: {
  capture: any;
  promptHint?: string | null;
  imageUrl: string;
}) => {
  const enabledRules = await getEnabledAutoDetectRules();
  if (enabledRules.length === 0) {
    throw new Error("No enabled auto detect rules configured");
  }

  const analysis = await recognizeImageWithMultimodal({
    imageUrl,
    candidateItemTypes: enabledRules,
    captureContext: {
      cameraName: capture.camera_name,
      cameraLocation: capture.camera_location,
      cameraLocationDesc: capture.camera_location_desc,
      capturedAt: capture.captured_at,
    },
    extraPromptHint: promptHint,
  });

  if (!analysis.matched || !analysis.itemTypeName) {
    return {
      matched: false,
      reason: analysis.reason || "No target detected",
      analysis,
    };
  }

  const matchedRule = enabledRules.find(
    (item) => item.name === analysis.itemTypeName,
  );
  if (!matchedRule) {
    return {
      matched: false,
      reason: "Model returned an unsupported auto detect rule",
      analysis,
    };
  }

  const confidence = normalizeDetectedConfidence(analysis.confidence);
  if (
    typeof matchedRule.confidenceThreshold === "number" &&
    confidence < matchedRule.confidenceThreshold
  ) {
    return {
      matched: false,
      reason: "Confidence below configured threshold",
      analysis,
    };
  }

  const proposed: CaptureDetectProposal = {
    ruleName: matchedRule.name,
    itemTypeId: matchedRule.mappedItemTypeId,
    itemTypeName: matchedRule.mappedItemTypeName,
    itemName: analysis.itemName || matchedRule.mappedItemTypeName,
    locationDesc: buildDetectedLocation(capture, analysis.locationDesc),
    confidence,
    reason: analysis.reason,
    promptHint: promptHint || null,
  };

  return {
    matched: true,
    proposed,
    analysis,
  };
};

const buildPreviewFromDetector = async ({
  capture,
  imageUrl,
  promptHint,
}: {
  capture: any;
  imageUrl: string;
  promptHint?: string | null;
}) => {
  if (!config.detector.enabled) {
    throw new Error("No auto recognition service is enabled");
  }

  const detections = await detectImage({
    imageUrl,
    targetLabels: [config.detector.targetLabel],
  });

  if (detections.length === 0) {
    return {
      matched: false,
      reason: "No target detected",
      detection: null,
    };
  }

  const bestDetection = detections[0];
  const mapped = DETECTOR_LABEL_MAP[bestDetection.label] || {
    itemTypeName: bestDetection.label,
    itemName: bestDetection.label,
  };
  const itemType = await ensureItemTypeByName(mapped.itemTypeName);

  const proposed: CaptureDetectProposal = {
    ruleName: bestDetection.label,
    itemTypeId: itemType.id,
    itemTypeName: itemType.name,
    itemName: mapped.itemName,
    locationDesc: buildDetectedLocation(capture),
    confidence: normalizeDetectedConfidence(bestDetection.confidence),
    promptHint: promptHint || null,
  };

  return {
    matched: true,
    proposed,
    detection: bestDetection,
  };
};

const previewCaptureDetection = async ({
  capture,
  promptHint,
}: {
  capture: any;
  promptHint?: string | null;
}) => {
  const enrichedCapture = await enrichRecordImages(capture);
  const imageUrl = enrichedCapture.image_path || enrichedCapture.thumbnail_path;

  if (!imageUrl) {
    throw new Error("Capture image is unavailable");
  }

  if (config.multimodal.enabled) {
    return buildPreviewFromMultimodal({
      capture,
      promptHint,
      imageUrl,
    });
  }

  return buildPreviewFromDetector({
    capture,
    imageUrl,
    promptHint,
  });
};

export const createCameraCapture = async (req: AuthRequest, res: Response) => {
  try {
    const cameraId = Number(req.params.id);
    const { image_path, capture_mode = "interval", captured_at } = req.body;

    if (!cameraId) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid camera id" });
    }

    if (!image_path) {
      return res
        .status(400)
        .json({ success: false, error: "Missing image_path" });
    }

    const hasAccess = await assertCameraAccessible(req, cameraId);
    if (!hasAccess) {
      return res
        .status(404)
        .json({ success: false, error: "Camera not found" });
    }

    const cameraResult = await query("SELECT id FROM cameras WHERE id = $1", [
      cameraId,
    ]);
    if (cameraResult.rows.length === 0) {
      return res
        .status(404)
        .json({ success: false, error: "Camera not found" });
    }

    if (
      !isMinioReady() &&
      typeof image_path === "string" &&
      isDataUrl(image_path)
    ) {
      return res.status(503).json({
        success: false,
        error:
          "Object storage is unavailable, capture upload is temporarily disabled",
      });
    }

    const capture = await createCaptureRecord({
      cameraId,
      imagePath: image_path,
      captureMode: capture_mode,
      capturedAt: captured_at,
    });

    res.status(201).json({ success: true, data: capture });
  } catch (error) {
    console.error("Create camera capture error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to create camera capture" });
  }
};

export const createLocalBrowserCapture = async (
  req: AuthRequest,
  res: Response,
) => {
  try {
    const { image_path, capture_mode = "interval", captured_at } = req.body;

    if (!req.user) {
      return res
        .status(401)
        .json({ success: false, error: "Missing auth context" });
    }

    if (!image_path) {
      return res
        .status(400)
        .json({ success: false, error: "Missing image_path" });
    }

    if (
      !isMinioReady() &&
      typeof image_path === "string" &&
      isDataUrl(image_path)
    ) {
      return res.status(503).json({
        success: false,
        error:
          "Object storage is unavailable, capture upload is temporarily disabled",
      });
    }

    const localCamera = await ensureLocalUsbCamera(req.user.id);
    const capture = await createCaptureRecord({
      cameraId: localCamera.id,
      imagePath: image_path,
      captureMode: capture_mode,
      capturedAt: captured_at,
    });

    res.status(201).json({ success: true, data: capture });
  } catch (error) {
    console.error("Create local browser capture error:", error);
    res
      .status(500)
      .json({
        success: false,
        error: "Failed to create local browser capture",
      });
  }
};

export const getCaptures = async (req: AuthRequest, res: Response) => {
  try {
    const { page = 1, pageSize = 20, camera_id } = req.query;
    const offset = (Number(page) - 1) * Number(pageSize);
    const accessibleCameraIds = await getAccessibleCameraIds(req.user!);
    const whereConditions: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;

    if (camera_id) {
      whereConditions.push(`cc.camera_id = $${paramIndex++}`);
      params.push(Number(camera_id));
    }

    paramIndex = appendCameraScope(
      req.user!,
      "cc.camera_id",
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
         FROM camera_captures cc
         ${whereClause}`,
      params,
    );
    const total = parseInt(countResult.rows[0].count, 10);

    params.push(Number(pageSize));
    params.push(offset);
    const result = await query(
      `SELECT cc.id, cc.camera_id, cc.item_record_id, cc.capture_mode, cc.image_path, cc.thumbnail_path,
              cc.captured_at, cc.created_at,
              CASE
                WHEN cc.item_record_id IS NOT NULL THEN 'recognized'
                ELSE cc.detect_status
              END AS detect_status,
              CASE
                WHEN cc.item_record_id IS NOT NULL THEN NULL
                ELSE cc.detect_message
              END AS detect_message,
              cc.manual_prompt_hint,
              c.name as camera_name, c.location as camera_location
              , ir.id as item_record_id, ir.item_name as linked_item_name,
                ir.recognized_at as linked_recognized_at,
                it.name as linked_item_type_name, it.color as linked_item_type_color
         FROM camera_captures cc
         LEFT JOIN cameras c ON cc.camera_id = c.id
         LEFT JOIN item_records ir ON ir.id = cc.item_record_id
         LEFT JOIN item_types it ON ir.item_type_id = it.id
         ${whereClause}
         ORDER BY cc.captured_at DESC
         LIMIT $${paramIndex++} OFFSET $${paramIndex}`,
      params,
    );

    const captures = await enrichRecordListImages(result.rows);
    res.json({
      success: true,
      data: {
        data: captures,
        total,
        page: Number(page),
        pageSize: Number(pageSize),
        totalPages: Math.ceil(total / Number(pageSize)),
      },
    });
  } catch (error) {
    console.error("Get captures error:", error);
    res.status(500).json({ success: false, error: "Failed to fetch captures" });
  }
};

export const getCapturesByCamera = async (req: AuthRequest, res: Response) => {
  try {
    const cameraId = Number(req.params.id);
    const { page = 1, pageSize = 20 } = req.query;
    const offset = (Number(page) - 1) * Number(pageSize);

    if (!cameraId) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid camera id" });
    }

    const hasAccess = await assertCameraAccessible(req, cameraId);
    if (!hasAccess) {
      return res
        .status(404)
        .json({ success: false, error: "Camera not found" });
    }

    const countResult = await query(
      "SELECT COUNT(*) FROM camera_captures WHERE camera_id = $1",
      [cameraId],
    );
    const total = parseInt(countResult.rows[0].count, 10);

    const result = await query(
      `SELECT cc.id, cc.camera_id, cc.item_record_id, cc.capture_mode, cc.image_path, cc.thumbnail_path,
              cc.captured_at, cc.created_at,
              CASE
                WHEN cc.item_record_id IS NOT NULL THEN 'recognized'
                ELSE cc.detect_status
              END AS detect_status,
              CASE
                WHEN cc.item_record_id IS NOT NULL THEN NULL
                ELSE cc.detect_message
              END AS detect_message,
              cc.manual_prompt_hint,
              c.name as camera_name, c.location as camera_location
              , ir.id as item_record_id, ir.item_name as linked_item_name,
                ir.recognized_at as linked_recognized_at,
                it.name as linked_item_type_name, it.color as linked_item_type_color
         FROM camera_captures cc
         LEFT JOIN cameras c ON cc.camera_id = c.id
         LEFT JOIN item_records ir ON ir.id = cc.item_record_id
         LEFT JOIN item_types it ON ir.item_type_id = it.id
        WHERE cc.camera_id = $1
        ORDER BY cc.captured_at DESC
        LIMIT $2 OFFSET $3`,
      [cameraId, Number(pageSize), offset],
    );

    const captures = await enrichRecordListImages(result.rows);
    res.json({
      success: true,
      data: {
        data: captures,
        total,
        page: Number(page),
        pageSize: Number(pageSize),
        totalPages: Math.ceil(total / Number(pageSize)),
      },
    });
  } catch (error) {
    console.error("Get captures by camera error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to fetch camera captures" });
  }
};

export const deleteCapture = async (req: AuthRequest, res: Response) => {
  try {
    const captureId = Number(req.params.id);

    if (!captureId) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid capture id" });
    }

    const existingCapture = await query(
      "SELECT id, camera_id FROM camera_captures WHERE id = $1",
      [captureId],
    );
    if (existingCapture.rows.length === 0) {
      return res
        .status(404)
        .json({ success: false, error: "Capture not found" });
    }

    const hasAccess = await assertCameraAccessible(
      req,
      existingCapture.rows[0].camera_id,
    );
    if (!hasAccess) {
      return res
        .status(404)
        .json({ success: false, error: "Capture not found" });
    }

    await query("DELETE FROM camera_captures WHERE id = $1", [captureId]);
    res.json({ success: true, message: "Capture deleted" });
  } catch (error) {
    console.error("Delete capture error:", error);
    res.status(500).json({ success: false, error: "Failed to delete capture" });
  }
};

export const detectCapturePreview = async (req: AuthRequest, res: Response) => {
  try {
    const captureId = Number(req.params.id);
    const promptHint = normalizePromptHint(req.body?.prompt_hint);

    if (!captureId) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid capture id" });
    }

    const capture = await getCaptureWithAccess(req, captureId);
    if (!capture) {
      return res
        .status(404)
        .json({ success: false, error: "Capture not found" });
    }

    if (capture.item_record_id) {
      return res.status(409).json({
        success: false,
        error:
          "This capture has already been converted to a recognition record",
      });
    }

    const effectivePromptHint =
      promptHint ?? normalizePromptHint(capture.manual_prompt_hint);
    const preview = await previewCaptureDetection({
      capture,
      promptHint: effectivePromptHint,
    });

    if (!preview.matched || !preview.proposed) {
      await updateCaptureDetectionState({
        captureId,
        status: "failed",
        message: preview.reason || "No target detected",
        promptHint: promptHint ?? undefined,
      });

      return res.json({
        success: true,
        data: {
          matched: false,
          reason: preview.reason || "No target detected",
          promptHint: effectivePromptHint,
        },
      });
    }

    await updateCaptureDetectionState({
      captureId,
      status: "pending",
      message: null,
      promptHint: promptHint ?? undefined,
    });

    res.json({
      success: true,
      data: {
        matched: true,
        proposed: preview.proposed,
      },
    });
  } catch (error: any) {
    if (
      typeof error?.message === "string" &&
      (error.message.includes("No enabled auto detect rules configured") ||
        error.message.includes("No auto recognition service is enabled") ||
        error.message.includes("Capture image is unavailable"))
    ) {
      return res.status(400).json({ success: false, error: error.message });
    }

    if (
      typeof error?.message === "string" &&
      (error.message.includes("MULTIMODAL_API_KEY") ||
        error.message.includes("Unsupported multimodal provider") ||
        error.message.includes("Multimodal recognition is disabled"))
    ) {
      return res.status(503).json({ success: false, error: error.message });
    }

    if (
      typeof error?.message === "string" &&
      (error.message.includes("速率限制") ||
        error.message.toLowerCase().includes("rate limit") ||
        error.message.toLowerCase().includes("too many requests"))
    ) {
      return res.status(429).json({ success: false, error: error.message });
    }

    console.error("Detect capture preview error:", error);
    res
      .status(500)
      .json({
        success: false,
        error: error?.message || "Failed to preview detect capture",
      });
  }
};

export const applyCaptureDetection = async (
  req: AuthRequest,
  res: Response,
) => {
  try {
    const captureId = Number(req.params.id);
    const { itemTypeId, itemName, locationDesc, confidence } = req.body || {};

    if (!captureId || !itemTypeId) {
      return res
        .status(400)
        .json({ success: false, error: "Missing detect payload" });
    }

    const capture = await getCaptureWithAccess(req, captureId);
    if (!capture) {
      return res
        .status(404)
        .json({ success: false, error: "Capture not found" });
    }

    if (capture.item_record_id) {
      return res.status(409).json({
        success: false,
        error:
          "This capture has already been converted to a recognition record",
      });
    }

    const itemType = await getActiveItemTypeById(Number(itemTypeId));
    if (!itemType) {
      return res
        .status(400)
        .json({ success: false, error: "Item type not found" });
    }

    const detectResult = await createDetectedRecordForCapture({
      capture,
      itemType,
      itemName:
        typeof itemName === "string" && itemName.trim()
          ? itemName.trim()
          : itemType.name,
      locationDesc:
        typeof locationDesc === "string" && locationDesc.trim()
          ? locationDesc.trim()
          : buildDetectedLocation(capture),
      confidence: normalizeDetectedConfidence(confidence),
      bbox: null,
    });

    res.json({
      success: true,
      data: {
        deduplicated: detectResult.deduplicated,
        record: detectResult.record,
      },
    });
  } catch (error: any) {
    if (error?.code === "23505") {
      return res.status(409).json({
        success: false,
        error:
          "This capture has already been converted to a recognition record",
      });
    }

    console.error("Apply capture detection error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to apply detect capture" });
  }
};

export const cancelCaptureDetection = async (
  req: AuthRequest,
  res: Response,
) => {
  try {
    const captureId = Number(req.params.id);

    if (!captureId) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid capture id" });
    }

    const capture = await getCaptureWithAccess(req, captureId);
    if (!capture) {
      return res
        .status(404)
        .json({ success: false, error: "Capture not found" });
    }

    if (capture.item_record_id) {
      return res.status(409).json({
        success: false,
        error:
          "This capture has already been converted to a recognition record",
      });
    }

    await updateCaptureDetectionState({
      captureId,
      status: "failed",
      message: "已取消自动确认，可补充提示后重试",
    });

    res.json({
      success: true,
      message: "Capture detection cancelled",
    });
  } catch (error) {
    console.error("Cancel capture detection error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to cancel detect capture" });
  }
};

export const detectCapture = async (req: AuthRequest, res: Response) => {
  try {
    const captureId = Number(req.params.id);
    if (!captureId) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid capture id" });
    }

    const capture = await getCaptureWithAccess(req, captureId);
    if (!capture) {
      return res
        .status(404)
        .json({ success: false, error: "Capture not found" });
    }

    if (capture.item_record_id) {
      return res.status(409).json({
        success: false,
        error:
          "This capture has already been converted to a recognition record",
      });
    }

    const promptHint =
      normalizePromptHint(req.body?.prompt_hint) ??
      normalizePromptHint(capture.manual_prompt_hint);
    const preview = await previewCaptureDetection({
      capture,
      promptHint,
    });

    if (!preview.matched || !preview.proposed) {
      await updateCaptureDetectionState({
        captureId,
        status: "failed",
        message: preview.reason || "No target detected",
      });

      return res.json({
        success: true,
        data: {
          detected: false,
          message: preview.reason || "No target detected",
          analysis: {
            provider: config.multimodal.enabled
              ? config.multimodal.provider
              : "detector",
            reason: preview.reason,
          },
        },
      });
    }

    const itemType = await getActiveItemTypeById(preview.proposed.itemTypeId);
    if (!itemType) {
      return res.status(400).json({
        success: false,
        error: "Item type not found",
      });
    }

    const detectResult = await createDetectedRecordForCapture({
      capture,
      itemType,
      itemName: preview.proposed.itemName,
      locationDesc: preview.proposed.locationDesc,
      confidence: preview.proposed.confidence,
      bbox: null,
    });

    res.json({
      success: true,
      data: {
        detected: true,
        deduplicated: detectResult.deduplicated,
        detection: {
          label: preview.proposed.ruleName || preview.proposed.itemTypeName,
          confidence: preview.proposed.confidence,
        },
        analysis: {
          provider: config.multimodal.enabled
            ? config.multimodal.provider
            : "detector",
          ruleName: preview.proposed.ruleName,
          itemTypeName: preview.proposed.itemTypeName,
          itemName: preview.proposed.itemName,
          locationDesc: preview.proposed.locationDesc,
          reason: preview.proposed.reason,
        },
        record: detectResult.record,
      },
    });
  } catch (error: any) {
    if (error?.code === "23505") {
      return res.status(409).json({
        success: false,
        error:
          "This capture has already been converted to a recognition record",
      });
    }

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
        error.message.includes("valid ModelScope token") ||
        error.message.toLowerCase().includes("api key") ||
        error.message.toLowerCase().includes("token is supplied"))
    ) {
      return res.status(503).json({
        success: false,
        error: error.message,
      });
    }

    if (
      typeof error?.message === "string" &&
      (error.message.includes("公网可访问图片 URL") ||
        error.message.includes("data URL 图片") ||
        error.message.includes(
          "ModelScope API-Inference 当前需要公网可访问图片 URL",
        ))
    ) {
      return res.status(503).json({
        success: false,
        error: error.message,
      });
    }

    console.error("Detect capture error:", error);
    res
      .status(500)
      .json({
        success: false,
        error: error?.message || "Failed to detect capture",
      });
  }
};

export const recognizeCapture = async (req: AuthRequest, res: Response) => {
  try {
    const captureId = Number(req.params.id);
    const { item_type_id, item_name, location_desc, confidence } = req.body;

    if (!captureId) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid capture id" });
    }

    if (!item_type_id) {
      return res
        .status(400)
        .json({ success: false, error: "Missing item_type_id" });
    }

    const numericConfidence = Number(confidence);
    if (
      Number.isNaN(numericConfidence) ||
      numericConfidence <= 0 ||
      numericConfidence > 1
    ) {
      return res.status(400).json({
        success: false,
        error: "Confidence must be a number between 0 and 1",
      });
    }

    const captureResult = await query(
      `SELECT cc.*, c.name as camera_name, c.location as camera_location, c.location_desc as camera_location_desc
         FROM camera_captures cc
         LEFT JOIN cameras c ON cc.camera_id = c.id
        WHERE cc.id = $1`,
      [captureId],
    );

    if (captureResult.rows.length === 0) {
      return res
        .status(404)
        .json({ success: false, error: "Capture not found" });
    }

    const capture = captureResult.rows[0];
    const hasAccess = await assertCameraAccessible(req, capture.camera_id);
    if (!hasAccess) {
      return res
        .status(404)
        .json({ success: false, error: "Capture not found" });
    }

    if (capture.item_record_id) {
      return res.status(409).json({
        success: false,
        error:
          "This capture has already been converted to a recognition record",
      });
    }

    const itemTypeResult = await query(
      `SELECT id, name, icon, color
         FROM item_types
        WHERE id = $1 AND is_active = true`,
      [Number(item_type_id)],
    );

    if (itemTypeResult.rows.length === 0) {
      return res
        .status(400)
        .json({ success: false, error: "Item type not found" });
    }

    const itemType = itemTypeResult.rows[0];
    const finalItemName =
      typeof item_name === "string" && item_name.trim()
        ? item_name.trim()
        : itemType.name;
    const finalLocation =
      typeof location_desc === "string" && location_desc.trim()
        ? location_desc.trim()
        : capture.camera_location ||
          capture.camera_location_desc ||
          "Capture linked record";

    const createdRecord = await withTransaction(async (client) => {
      const inserted = await client.query(
        `INSERT INTO item_records (
           camera_id, item_type_id, item_name, location_desc,
           image_path, thumbnail_path, confidence, recognized_at, is_verified, source_capture_id
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true, $9)
         RETURNING id`,
        [
          capture.camera_id,
          itemType.id,
          finalItemName,
          finalLocation,
          capture.image_path,
          capture.thumbnail_path || capture.image_path,
          numericConfidence,
          capture.captured_at,
          capture.id,
        ],
      );

      const recordId = inserted.rows[0].id;
      await client.query(
        `UPDATE camera_captures
            SET item_record_id = $1,
                detect_status = 'recognized',
                detect_message = NULL
          WHERE id = $2`,
        [recordId, capture.id],
      );
      const detailed = await client.query(
        `SELECT ir.*, c.name as camera_name, c.location as camera_location,
                it.name as item_type_name, it.icon as item_type_icon, it.color as item_type_color
           FROM item_records ir
           LEFT JOIN cameras c ON ir.camera_id = c.id
           LEFT JOIN item_types it ON ir.item_type_id = it.id
          WHERE ir.id = $1`,
        [recordId],
      );

      return detailed.rows[0];
    });

    const record = await enrichRecordImages(createdRecord);
    res.status(201).json({ success: true, data: record });
  } catch (error: any) {
    if (error?.code === "23505") {
      return res.status(409).json({
        success: false,
        error:
          "This capture has already been converted to a recognition record",
      });
    }

    console.error("Recognize capture error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to convert capture to record" });
  }
};
