import { Router } from "express";
import {
  getItemRecords,
  getItemRecordById,
  createItemRecord,
  createLocalMobileRecord,
  deleteItemRecord,
  getItemTypes,
  createItemType,
  exportItemRecords,
  getLatestItemLocation,
  previewRedetectItemRecord,
  applyRedetectItemRecord,
} from "../controllers/itemController";
import {
  getAutoDetectRules,
  createAutoDetectRule,
  updateAutoDetectRule,
  deleteAutoDetectRule,
} from "../controllers/autoDetectRuleController";
import { authMiddleware, adminMiddleware } from "../middleware/auth";

const router = Router();

router.use(authMiddleware);

router.get("/", getItemRecords);
router.get("/export", exportItemRecords);
router.get("/types", getItemTypes);
router.get("/latest-location", getLatestItemLocation);
router.post("/local-detect", createLocalMobileRecord);
router.post("/:id/redetect-preview", previewRedetectItemRecord);
router.post("/:id/redetect-apply", applyRedetectItemRecord);
router.get("/auto-detect-rules", adminMiddleware, getAutoDetectRules);
router.post("/auto-detect-rules", adminMiddleware, createAutoDetectRule);
router.put("/auto-detect-rules/:id", adminMiddleware, updateAutoDetectRule);
router.delete("/auto-detect-rules/:id", adminMiddleware, deleteAutoDetectRule);
router.get("/:id", getItemRecordById);

router.use(adminMiddleware);
router.post("/", createItemRecord);
router.delete("/:id", deleteItemRecord);
router.post("/types", createItemType);

export default router;
