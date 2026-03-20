import { Response } from 'express';
import { query } from '../config/database';
import { getCache, setCache } from '../config/redis';
import { AuthRequest } from '../middleware/auth';

export const getDashboardStats = async (req: AuthRequest, res: Response) => {
  try {
    const cacheKey = 'dashboard:stats';
    const cached = await getCache(cacheKey);
    if (cached) {
      return res.json({ success: true, data: cached });
    }

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const todayResult = await query(
      'SELECT COUNT(*) FROM item_records WHERE recognized_at >= $1',
      [todayStart]
    );
    const todayRecognitions = parseInt(todayResult.rows[0].count);

    const cameraResult = await query(
      `SELECT
         COUNT(*) as total,
         COUNT(CASE WHEN status = 'online' THEN 1 END) as online
       FROM cameras`
    );
    const totalCameras = parseInt(cameraResult.rows[0].total);
    const onlineCameras = parseInt(cameraResult.rows[0].online);

    const alertResult = await query(
      'SELECT COUNT(*) FROM alerts WHERE is_read = false'
    );
    const activeAlerts = parseInt(alertResult.rows[0].count);

    const trendResult = await query(
      `SELECT DATE(recognized_at) as date, COUNT(*) as count
       FROM item_records
       WHERE recognized_at >= NOW() - INTERVAL '7 days'
       GROUP BY DATE(recognized_at)
       ORDER BY date`
    );
    const recognitionTrend = trendResult.rows.map((r: any) => ({
      date: r.date.toISOString().split('T')[0],
      count: parseInt(r.count),
    }));

    const distributionResult = await query(
      `SELECT it.name, COUNT(*) as count
       FROM item_records ir
       JOIN item_types it ON ir.item_type_id = it.id
       WHERE ir.recognized_at >= NOW() - INTERVAL '30 days'
       GROUP BY it.name
       ORDER BY count DESC`
    );
    const itemDistribution = distributionResult.rows.map((r: any) => ({
      name: r.name,
      value: parseInt(r.count),
    }));

    const hourlyResult = await query(
      `SELECT EXTRACT(HOUR FROM recognized_at) as hour, COUNT(*) as count
       FROM item_records
       WHERE recognized_at >= NOW() - INTERVAL '24 hours'
       GROUP BY EXTRACT(HOUR FROM recognized_at)
       ORDER BY hour`
    );
    const hourlyDistribution = hourlyResult.rows.map((r: any) => ({
      hour: parseInt(r.hour),
      count: parseInt(r.count),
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
    console.error('Get dashboard stats error:', error);
    res.status(500).json({ success: false, error: '获取统计数据失败' });
  }
};

export const getSystemConfigs = async (req: AuthRequest, res: Response) => {
  try {
    const { category } = req.query;

    let whereClause = '';
    const params: any[] = [];

    if (category) {
      whereClause = 'WHERE category = $1';
      params.push(category);
    }

    const result = await query(
      `SELECT * FROM system_configs ${whereClause} ORDER BY category, key`,
      params
    );

    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error('Get system configs error:', error);
    res.status(500).json({ success: false, error: '获取配置失败' });
  }
};

export const updateSystemConfig = async (req: AuthRequest, res: Response) => {
  try {
    const { key } = req.params;
    const { value } = req.body;

    const result = await query(
      `UPDATE system_configs
       SET value = $1, updated_by = $2, updated_at = CURRENT_TIMESTAMP
       WHERE key = $3
       RETURNING *`,
      [value, req.user!.id, key]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: '配置项不存在' });
    }

    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    console.error('Update system config error:', error);
    res.status(500).json({ success: false, error: '更新配置失败' });
  }
};

export const getUserCameraPermissions = async (req: AuthRequest, res: Response) => {
  try {
    const { user_id } = req.params;

    const result = await query(
      `SELECT ucp.*, c.name as camera_name, c.location
       FROM user_camera_permissions ucp
       JOIN cameras c ON ucp.camera_id = c.id
       WHERE ucp.user_id = $1`,
      [user_id]
    );

    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error('Get user camera permissions error:', error);
    res.status(500).json({ success: false, error: '获取权限列表失败' });
  }
};

export const updateUserCameraPermissions = async (req: AuthRequest, res: Response) => {
  try {
    const { user_id } = req.params;
    const { permissions } = req.body;

    await query('BEGIN');

    await query('DELETE FROM user_camera_permissions WHERE user_id = $1', [user_id]);

    for (const perm of permissions) {
      await query(
        `INSERT INTO user_camera_permissions (user_id, camera_id, can_view, can_control)
         VALUES ($1, $2, $3, $4)`,
        [user_id, perm.camera_id, perm.can_view, perm.can_control]
      );
    }

    await query('COMMIT');

    res.json({ success: true, message: '权限更新成功' });
  } catch (error) {
    await query('ROLLBACK');
    console.error('Update user camera permissions error:', error);
    res.status(500).json({ success: false, error: '更新权限失败' });
  }
};