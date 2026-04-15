import { Response } from "express";
import { query } from "../config/database";
import { getCache, setCache, deleteCache } from "../config/redis";
import { AuthRequest } from "../middleware/auth";
import {
  appendCameraScope,
  getAccessibleCameraIds,
  isAdminUser,
} from "../services/accessScope";

export const getCameras = async (req: AuthRequest, res: Response) => {
  try {
    const { page = 1, pageSize = 20, status, search } = req.query;
    const offset = (Number(page) - 1) * Number(pageSize);
    const accessibleCameraIds = await getAccessibleCameraIds(req.user!);

    let whereConditions: string[] = [];
    let params: any[] = [];
    let paramIndex = 1;

    if (status) {
      whereConditions.push(`c.status = $${paramIndex++}`);
      params.push(status);
    }
    if (search) {
      whereConditions.push(
        `(c.name ILIKE $${paramIndex} OR c.location ILIKE $${paramIndex})`,
      );
      params.push(`%${search}%`);
      paramIndex++;
    }

    paramIndex = appendCameraScope(
      req.user!,
      "c.id",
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
      `SELECT COUNT(*) FROM cameras c ${whereClause}`,
      params,
    );
    const total = parseInt(countResult.rows[0].count);

    params.push(Number(pageSize));
    params.push(offset);
    const result = await query(
      `SELECT c.*, u.username as created_by_name
       FROM cameras c
       LEFT JOIN users u ON c.created_by = u.id
       ${whereClause}
       ORDER BY c.created_at DESC
       LIMIT $${paramIndex++} OFFSET $${paramIndex}`,
      params,
    );

    res.json({
      success: true,
      data: {
        data: result.rows,
        total,
        page: Number(page),
        pageSize: Number(pageSize),
        totalPages: Math.ceil(total / Number(pageSize)),
      },
    });
  } catch (error) {
    console.error("Get cameras error:", error);
    res.status(500).json({ success: false, error: "获取摄像头列表失败" });
  }
};

export const getCameraById = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const cameraId = Number(id);
    const accessibleCameraIds = await getAccessibleCameraIds(req.user!);

    if (
      !isAdminUser(req.user!) &&
      accessibleCameraIds !== null &&
      !accessibleCameraIds.includes(cameraId)
    ) {
      return res
        .status(404)
        .json({ success: false, error: "鎽勫儚澶翠笉瀛樺湪" });
    }

    const cacheKey = `camera:${id}`;
    const cached = await getCache(cacheKey);
    if (cached) {
      return res.json({ success: true, data: cached });
    }

    const result = await query(
      `SELECT c.*, u.username as created_by_name
       FROM cameras c
       LEFT JOIN users u ON c.created_by = u.id
       WHERE c.id = $1`,
      [id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: "摄像头不存在" });
    }

    const camera = result.rows[0];
    await setCache(cacheKey, camera, 60);

    res.json({ success: true, data: camera });
  } catch (error) {
    console.error("Get camera error:", error);
    res.status(500).json({ success: false, error: "获取摄像头详情失败" });
  }
};

export const createCamera = async (req: AuthRequest, res: Response) => {
  try {
    const { name, rtsp_url, hls_url, location, location_desc } = req.body;

    if (!name || !rtsp_url) {
      return res
        .status(400)
        .json({ success: false, error: "请填写摄像头名称和RTSP地址" });
    }

    const result = await query(
      `INSERT INTO cameras (name, rtsp_url, hls_url, location, location_desc, created_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [name, rtsp_url, hls_url, location, location_desc, req.user!.id],
    );

    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (error) {
    console.error("Create camera error:", error);
    res.status(500).json({ success: false, error: "创建摄像头失败" });
  }
};

export const updateCamera = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { name, rtsp_url, hls_url, location, location_desc, is_enabled } =
      req.body;

    let updateFields = [];
    let params: any[] = [];
    let paramIndex = 1;

    if (name) {
      updateFields.push(`name = $${paramIndex++}`);
      params.push(name);
    }
    if (rtsp_url) {
      updateFields.push(`rtsp_url = $${paramIndex++}`);
      params.push(rtsp_url);
    }
    if (hls_url !== undefined) {
      updateFields.push(`hls_url = $${paramIndex++}`);
      params.push(hls_url);
    }
    if (location !== undefined) {
      updateFields.push(`location = $${paramIndex++}`);
      params.push(location);
    }
    if (location_desc !== undefined) {
      updateFields.push(`location_desc = $${paramIndex++}`);
      params.push(location_desc);
    }
    if (is_enabled !== undefined) {
      updateFields.push(`is_enabled = $${paramIndex++}`);
      params.push(is_enabled);
    }

    if (updateFields.length === 0) {
      return res
        .status(400)
        .json({ success: false, error: "没有要更新的字段" });
    }

    updateFields.push(`updated_at = CURRENT_TIMESTAMP`);
    params.push(id);

    const result = await query(
      `UPDATE cameras SET ${updateFields.join(", ")} WHERE id = $${paramIndex} RETURNING *`,
      params,
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: "摄像头不存在" });
    }

    await deleteCache(`camera:${id}`);

    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    console.error("Update camera error:", error);
    res.status(500).json({ success: false, error: "更新摄像头失败" });
  }
};

export const deleteCamera = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const result = await query(
      "DELETE FROM cameras WHERE id = $1 RETURNING id",
      [id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: "摄像头不存在" });
    }

    await deleteCache(`camera:${id}`);

    res.json({ success: true, message: "摄像头已删除" });
  } catch (error) {
    console.error("Delete camera error:", error);
    res.status(500).json({ success: false, error: "删除摄像头失败" });
  }
};

export const updateCameraHeartbeat = async (
  req: AuthRequest,
  res: Response,
) => {
  try {
    const { id } = req.params;
    const { cpu_usage, memory_usage, network_latency } = req.body;

    const result = await query(
      `UPDATE cameras
       SET status = 'online',
           last_heartbeat = CURRENT_TIMESTAMP,
           cpu_usage = $1,
           memory_usage = $2,
           network_latency = $3,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $4
       RETURNING id, status`,
      [cpu_usage, memory_usage, network_latency, id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: "摄像头不存在" });
    }

    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    console.error("Update camera heartbeat error:", error);
    res.status(500).json({ success: false, error: "更新心跳失败" });
  }
};
