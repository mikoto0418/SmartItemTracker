import { Router } from "express";
import { authMiddleware } from "../middleware/auth";
import {
  createLocalBrowserCapture,
  detectCapturePreview,
  applyCaptureDetection,
  cancelCaptureDetection,
  detectCapture,
  deleteCapture,
  getCaptures,
  recognizeCapture,
} from "../controllers/captureController";

const router = Router();

router.use(authMiddleware);

router.get("/", getCaptures);
router.post("/local-browser", createLocalBrowserCapture);
router.post("/:id/detect-preview", detectCapturePreview);
router.post("/:id/detect-apply", applyCaptureDetection);
router.post("/:id/detect-cancel", cancelCaptureDetection);
router.post("/:id/detect", detectCapture);
router.post("/:id/recognize", recognizeCapture);
router.delete("/:id", deleteCapture);

export default router;
