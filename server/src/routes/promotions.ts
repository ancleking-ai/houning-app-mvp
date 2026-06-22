import { Router } from "express";
import {
  getClosingSpecialStatus,
  processClosingSpecialPush,
} from "../services/closingSpecialPush.js";

const router = Router();

router.get("/closing-specials", (req, res) => {
  const userId = typeof req.query.user_id === "string" ? req.query.user_id : undefined;
  res.json(getClosingSpecialStatus(userId));
});

router.post("/closing-specials/push-now", (req, res) => {
  const userId = typeof req.body?.user_id === "string" ? req.body.user_id : undefined;
  const sent = processClosingSpecialPush(true);
  res.json({ sent, status: getClosingSpecialStatus(userId) });
});

export default router;
