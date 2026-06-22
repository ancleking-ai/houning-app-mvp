import { Router } from "express";
import {
  getInventoryStatus,
  syncMockInventory,
} from "../services/inventoryMock.js";

const router = Router();

router.get("/status", (_req, res) => {
  res.json(getInventoryStatus());
});

router.post("/sync", (_req, res) => {
  const result = syncMockInventory();
  const status = getInventoryStatus();
  res.json({ ...result, next_sync_at: status.next_sync_at });
});

export default router;
