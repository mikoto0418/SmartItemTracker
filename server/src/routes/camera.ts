import { Router } from "express";
import {
  getCameras,
  getCameraById,
  createCamera,
  updateCamera,
  deleteCamera,
  updateCameraHeartbeat,
} from "../controllers/cameraController";
import {
  createCameraCapture,
  getCapturesByCamera,
} from "../controllers/captureController";
import { authMiddleware, adminMiddleware } from "../middleware/auth";

const router = Router();

router.use(authMiddleware);

router.get("/", getCameras);
router.get("/:id/captures", getCapturesByCamera);
router.post("/:id/captures", createCameraCapture);
router.get("/:id", getCameraById);

router.use(adminMiddleware);
router.post("/", createCamera);
router.put("/:id", updateCamera);
router.delete("/:id", deleteCamera);
router.post("/:id/heartbeat", updateCameraHeartbeat);

export default router;
