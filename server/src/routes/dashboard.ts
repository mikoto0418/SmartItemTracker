import { Router } from 'express';
import {
  getDashboardStats,
  getSystemConfigs,
  updateSystemConfig,
  getUserCameraPermissions,
  updateUserCameraPermissions,
} from '../controllers/dashboardController';
import { authMiddleware, adminMiddleware } from '../middleware/auth';

const router = Router();

router.use(authMiddleware);

router.get('/stats', getDashboardStats);

router.use(adminMiddleware);
router.get('/configs', getSystemConfigs);
router.put('/configs/:key', updateSystemConfig);
router.get('/users/:user_id/permissions', getUserCameraPermissions);
router.put('/users/:user_id/permissions', updateUserCameraPermissions);

export default router;