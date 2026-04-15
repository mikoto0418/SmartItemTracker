import { Response } from "express";
import { query, withTransaction } from "../config/database";
import { getCache, setCache } from "../config/redis";
import { AuthRequest } from "../middleware/auth";
import {
  appendCameraScope,
  getAccessibleCameraIds,
  isAdminUser,
} from "../services/accessScope";

const buildEmptyStats = () => ({
  todayRecognitions: 0,
  totalCameras: 0,
  onlineCameras: 0,
  activeAlerts: 0,
  recognitionTrend: [],
  itemDistribution: [],
  hourlyDistribution: [],
});

export const getDashboardStats = async (req: AuthRequest, res: Response) => {
  try {
    const cacheKey = isAdminUser(req.user!)
      ? "dashboard:stats:admin"
      : `dashboard:stats:user:${req.user!.id}`;
    const cached = await getCache(cacheKey);
    if (cached) {
      return res.json({ success: true, data: cached });
    }

    const accessibleCameraIds = await getAccessibleCameraIds(req.user!);
    if (
      !isAdminUser(req.user!) &&
      accessibleCameraIds !== null &&
      accessibleCameraIds.length === 0
    ) {
      const emptyStats = buildEmptyStats();
      await setCache(cacheKey, emptyStats, 60);
      return res.json({ success: true, data: emptyStats });
    }

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const todayWhereConditions = ["recognized_at >= $1"];
    const todayParams: any[] = [todayStart];
    appendCameraScope(
      req.user!,
      "camera_id",
      todayWhereConditions,
      todayParams,
      2,
      accessibleCameraIds,
    );
    const todayResult = await query(
      `SELECT COUNT(*)
         FROM item_records
        WHERE ${todayWhereConditions.join(" AND ")}`,
      todayParams,
    );
    const todayRecognitions = parseInt(todayResult.rows[0].count, 10);

    const cameraWhereConditions: string[] = [];
    const cameraParams: any[] = [];
    appendCameraScope(
      req.user!,
      "id",
      cameraWhereConditions,
      cameraParams,
      1,
      accessibleCameraIds,
    );
    const cameraWhereClause =
      cameraWhereConditions.length > 0
        ? `WHERE ${cameraWhereConditions.join(" AND ")}`
        : "";
    const cameraResult = await query(
      `SELECT COUNT(*) as total,
              COUNT(CASE WHEN status = 'online' THEN 1 END) as online
         FROM cameras
         ${cameraWhereClause}`,
      cameraParams,
    );
    const totalCameras = parseInt(cameraResult.rows[0].total, 10);
    const onlineCameras = parseInt(cameraResult.rows[0].online, 10);

    let alertQuery = "SELECT COUNT(*) FROM alerts WHERE is_read = false";
    let alertParams: any[] = [];
    if (!isAdminUser(req.user!) && accessibleCameraIds !== null) {
      alertQuery += " AND (camera_id IS NULL OR camera_id = ANY($1))";
      alertParams = [accessibleCameraIds];
    }
    const alertResult = await query(alertQuery, alertParams);
    const activeAlerts = parseInt(alertResult.rows[0].count, 10);

    const trendWhereConditions = [`recognized_at >= NOW() - INTERVAL '7 days'`];
    const trendParams: any[] = [];
    appendCameraScope(
      req.user!,
      "camera_id",
      trendWhereConditions,
      trendParams,
      1,
      accessibleCameraIds,
    );
    const trendResult = await query(
      `SELECT DATE(recognized_at) as date, COUNT(*) as count
         FROM item_records
        WHERE ${trendWhereConditions.join(" AND ")}
        GROUP BY DATE(recognized_at)
        ORDER BY date`,
      trendParams,
    );
    const recognitionTrend = trendResult.rows.map((row: any) => ({
      date: row.date.toISOString().split("T")[0],
      count: parseInt(row.count, 10),
    }));

    const distributionWhereConditions = [
      `ir.recognized_at >= NOW() - INTERVAL '30 days'`,
    ];
    const distributionParams: any[] = [];
    appendCameraScope(
      req.user!,
      "ir.camera_id",
      distributionWhereConditions,
      distributionParams,
      1,
      accessibleCameraIds,
    );
    const distributionResult = await query(
      `SELECT it.name, COUNT(*) as count
         FROM item_records ir
         JOIN item_types it ON ir.item_type_id = it.id
        WHERE ${distributionWhereConditions.join(" AND ")}
        GROUP BY it.name
        ORDER BY count DESC`,
      distributionParams,
    );
    const itemDistribution = distributionResult.rows.map((row: any) => ({
      name: row.name,
      value: parseInt(row.count, 10),
    }));

    const hourlyWhereConditions = [
      `recognized_at >= NOW() - INTERVAL '24 hours'`,
    ];
    const hourlyParams: any[] = [];
    appendCameraScope(
      req.user!,
      "camera_id",
      hourlyWhereConditions,
      hourlyParams,
      1,
      accessibleCameraIds,
    );
    const hourlyResult = await query(
      `SELECT EXTRACT(HOUR FROM recognized_at) as hour, COUNT(*) as count
         FROM item_records
        WHERE ${hourlyWhereConditions.join(" AND ")}
        GROUP BY EXTRACT(HOUR FROM recognized_at)
        ORDER BY hour`,
      hourlyParams,
    );
    const hourlyDistribution = hourlyResult.rows.map((row: any) => ({
      hour: parseInt(row.hour, 10),
      count: parseInt(row.count, 10),
    }));

    const stats = {
      todayRecognitions,
      totalCameras,
      onlineCameras,
      activeAlerts,
      recognitionTrend,
      itemDistribution,
      hourlyDistribution,
    };

    await setCache(cacheKey, stats, 60);
    res.json({ success: true, data: stats });
  } catch (error) {
    console.error("Get dashboard stats error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to fetch dashboard stats" });
  }
};

export const getSystemConfigs = async (req: AuthRequest, res: Response) => {
  try {
    const { category } = req.query;
    let whereClause = "";
    const params: any[] = [];

    if (category) {
      whereClause = "WHERE category = $1";
      params.push(category);
    }

    const result = await query(
      `SELECT *
         FROM system_configs
         ${whereClause}
        ORDER BY category, key`,
      params,
    );

    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error("Get system configs error:", error);
    res.status(500).json({ success: false, error: "Failed to fetch configs" });
  }
};

export const updateSystemConfig = async (req: AuthRequest, res: Response) => {
  try {
    const { key } = req.params;
    const { value } = req.body;

    const result = await query(
      `UPDATE system_configs
          SET value = $1,
              updated_by = $2,
              updated_at = CURRENT_TIMESTAMP
        WHERE key = $3
      RETURNING *`,
      [value, req.user!.id, key],
    );

    if (result.rows.length === 0) {
      return res
        .status(404)
        .json({ success: false, error: "Config not found" });
    }

    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    console.error("Update system config error:", error);
    res.status(500).json({ success: false, error: "Failed to update config" });
  }
};

export const getUserCameraPermissions = async (
  req: AuthRequest,
  res: Response,
) => {
  try {
    const { user_id } = req.params;

    const result = await query(
      `SELECT ucp.*, c.name as camera_name, c.location
         FROM user_camera_permissions ucp
         JOIN cameras c ON ucp.camera_id = c.id
        WHERE ucp.user_id = $1`,
      [user_id],
    );

    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error("Get user camera permissions error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to fetch permissions" });
  }
};

export const updateUserCameraPermissions = async (
  req: AuthRequest,
  res: Response,
) => {
  try {
    const { user_id } = req.params;
    const { permissions } = req.body;

    if (!Array.isArray(permissions)) {
      return res
        .status(400)
        .json({ success: false, error: "permissions must be an array" });
    }

    await withTransaction(async (client) => {
      await client.query(
        "DELETE FROM user_camera_permissions WHERE user_id = $1",
        [user_id],
      );

      for (const permission of permissions) {
        await client.query(
          `INSERT INTO user_camera_permissions (user_id, camera_id, can_view, can_control)
           VALUES ($1, $2, $3, $4)`,
          [
            user_id,
            permission.camera_id,
            permission.can_view,
            permission.can_control,
          ],
        );
      }
    });

    res.json({ success: true, message: "Permissions updated" });
  } catch (error) {
    console.error("Update user camera permissions error:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to update permissions" });
  }
};
