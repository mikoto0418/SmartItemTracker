import { Router } from 'express';
import {
  getItemRecords,
  getItemRecordById,
  createItemRecord,
  deleteItemRecord,
  getItemTypes,
  createItemType,
  exportItemRecords,
} from '../controllers/itemController';
import { authMiddleware, adminMiddleware } from '../middleware/auth';

const router = Router();

router.use(authMiddleware);

router.get('/', getItemRecords);
router.get('/export', exportItemRecords);
router.get('/types', getItemTypes);
router.get('/:id', getItemRecordById);

router.use(adminMiddleware);
router.post('/', createItemRecord);
router.delete('/:id', deleteItemRecord);
router.post('/types', createItemType);

export default router;