import { Response } from "express";
import { query } from "../config/database";
import { AuthRequest } from "../middleware/auth";
import {
  enrichRecordImages,
  enrichRecordListImages,
  isDataUrl,
  uploadBase64Image,
} from "../config/minio";

const DEFAULT_LOCAL_CAMERA_NAME = "本地浏览器摄像头";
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
      "本地设备",
      "浏览器接入的本地摄像头",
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
    let whereConditions = [];
    let params: any[] = [];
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

    const whereClause =
      whereConditions.length > 0
        ? `WHERE ${whereConditions.join(" AND ")}`
        : "";

    const countResult = await query(
      `SELECT COUNT(*) FROM item_records ir ${whereClause}`,
      params,
    );
    const total = parseInt(countResult.rows[0].count);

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
    res.status(500).json({ success: false, error: "获取识别记录失败" });
  }
};

export const getItemRecordById = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const result = await query(
      `SELECT ir.*, c.name as camera_name, c.location as camera_location,
              it.name as item_type_name, it.icon as item_type_icon, it.color as item_type_color
       FROM item_records ir
       LEFT JOIN cameras c ON ir.camera_id = c.id
       LEFT JOIN item_types it ON ir.item_type_id = it.id
       WHERE ir.id = $1`,
      [id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: "记录不存在" });
    }

    const record = await enrichRecordImages(result.rows[0]);

    res.json({ success: true, data: record });
  } catch (error) {
    console.error("Get item record error:", error);
    res.status(500).json({ success: false, error: "获取记录详情失败" });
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
      return res.status(400).json({ success: false, error: "请填写必要信息" });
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
      `INSERT INTO item_records (camera_id, item_type_id, item_name, location_desc,
         image_path, thumbnail_path, confidence, bbox_x, bbox_y, bbox_width, bbox_height)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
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
      ],
    );

    const record = await enrichRecordImages(result.rows[0]);

    res.status(201).json({ success: true, data: record });
  } catch (error) {
    console.error("Create item record error:", error);
    res.status(500).json({ success: false, error: "创建记录失败" });
  }
};

export const createLocalMobileRecord = async (
  req: AuthRequest,
  res: Response,
) => {
  try {
    const { location_desc, image_path, confidence, item_name } = req.body;

    if (!req.user) {
      return res.status(401).json({ success: false, error: "未提供认证信息" });
    }

    if (!location_desc || !image_path) {
      return res
        .status(400)
        .json({ success: false, error: "请提供位置描述和截图" });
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
    res.status(500).json({ success: false, error: "本地手机识别记录创建失败" });
  }
};

export const getLatestItemLocation = async (
  req: AuthRequest,
  res: Response,
) => {
  try {
    const { item_type_name = DEFAULT_MOBILE_ITEM_TYPE, item_name } = req.query;
    const params: Array<string> = [];
    const whereConditions: string[] = [];

    if (item_type_name) {
      params.push(String(item_type_name));
      whereConditions.push(`it.name = $${params.length}`);
    }

    if (item_name) {
      params.push(`%${String(item_name)}%`);
      whereConditions.push(`ir.item_name ILIKE $${params.length}`);
    }

    const whereClause =
      whereConditions.length > 0
        ? `WHERE ${whereConditions.join(" AND ")}`
        : "";

    const result = await query(
      `SELECT ir.id, ir.item_name, ir.location_desc, ir.image_path, ir.thumbnail_path,
              ir.confidence, ir.recognized_at, c.id as camera_id, c.name as camera_name,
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

    res.json({
      success: true,
      data: latestRecord,
    });
  } catch (error) {
    console.error("Get latest item location error:", error);
    res.status(500).json({ success: false, error: "获取物品最后位置失败" });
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
      return res.status(404).json({ success: false, error: "记录不存在" });
    }

    res.json({ success: true, message: "记录已删除" });
  } catch (error) {
    console.error("Delete item record error:", error);
    res.status(500).json({ success: false, error: "删除记录失败" });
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
    res.status(500).json({ success: false, error: "获取物品类型失败" });
  }
};

export const createItemType = async (req: AuthRequest, res: Response) => {
  try {
    const { name, icon, color, description } = req.body;

    if (!name) {
      return res.status(400).json({ success: false, error: "请填写类型名称" });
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
      return res.status(400).json({ success: false, error: "类型名称已存在" });
    }
    console.error("Create item type error:", error);
    res.status(500).json({ success: false, error: "创建类型失败" });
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

    let whereConditions = [];
    let params: any[] = [];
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
    } else {
      const headers = ["ID,摄像头,物品类型,物品名称,位置描述,置信度,识别时间"];
      const rows = result.rows.map(
        (r: any) =>
          `${r.id},"${r.camera_name}","${r.item_type_name}","${r.item_name || ""}","${r.location_desc || ""}",${r.confidence},"${r.recognized_at}"`,
      );

      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        "attachment; filename=item_records.csv",
      );

      res.send("\ufeff" + headers.concat(rows).join("\n"));
    }
  } catch (error) {
    console.error("Export item records error:", error);
    res.status(500).json({ success: false, error: "导出失败" });
  }
};
