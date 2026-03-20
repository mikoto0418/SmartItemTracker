import { Router } from 'express';
import {
  login,
  getCurrentUser,
  getUsers,
  createUser,
  updateUser,
  deleteUser,
} from '../controllers/authController';
import { authMiddleware, adminMiddleware } from '../middleware/auth';

const router = Router();

router.post('/login', login);

router.use(authMiddleware);
router.get('/me', getCurrentUser);

router.use(adminMiddleware);
router.get('/users', getUsers);
router.post('/users', createUser);
router.put('/users/:id', updateUser);
router.delete('/users/:id', deleteUser);

export default router;