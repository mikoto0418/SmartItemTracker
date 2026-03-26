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
} from "../controllers/itemController";
import { authMiddleware, adminMiddleware } from "../middleware/auth";

const router = Router();

router.use(authMiddleware);

router.get("/", getItemRecords);
router.get("/export", exportItemRecords);
router.get("/types", getItemTypes);
router.get("/latest-location", getLatestItemLocation);
router.post("/local-detect", createLocalMobileRecord);
router.get("/:id", getItemRecordById);

router.use(adminMiddleware);
router.post("/", createItemRecord);
router.delete("/:id", deleteItemRecord);
router.post("/types", createItemType);

export default router;
