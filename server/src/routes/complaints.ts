import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { getUserById } from "../services/users.js";
import {
  COMPLAINT_TYPES,
  addComplaintEvidence,
  cancelComplaintTicket,
  createComplaintTicket,
  getComplaintTicket,
  isValidComplaintType,
  listComplaintTickets,
  submitComplaintSatisfaction,
} from "../services/complaintTickets.js";

const router = Router();

function requireWechatMember(req: Parameters<typeof requireAuth>[0], res: Parameters<typeof requireAuth>[1], next: Parameters<typeof requireAuth>[2]): void {
  requireAuth(req, res, () => {
    if (res.headersSent) {
      return;
    }
    const user = getUserById(req.authUserId!);
    if (!user || user.auth_provider !== "wechat") {
      res.status(403).json({
        error: "COMPLAINT_WECHAT_REQUIRED",
        message: "提交客诉需要先微信登录",
      });
      return;
    }
    next();
  });
}

router.use(requireWechatMember);

router.get("/types", (_req, res) => {
  res.json({ types: COMPLAINT_TYPES });
});

router.get("/tickets", (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 50);
  res.json({ tickets: listComplaintTickets(req.authUserId!, limit) });
});

router.get("/tickets/:ticketId", (req, res) => {
  const ticket = getComplaintTicket(req.params.ticketId, req.authUserId!);
  if (!ticket) {
    res.status(404).json({ error: "工单不存在" });
    return;
  }
  res.json({ ticket });
});

router.post("/tickets", (req, res) => {
  const {
    complaint_type,
    description,
    product_id,
    product_name,
    purchase_id,
    chat_session_id,
    evidence_image_urls,
    store_id,
  } = req.body ?? {};

  if (typeof complaint_type !== "string" || !isValidComplaintType(complaint_type)) {
    res.status(400).json({ error: "complaint_type 无效" });
    return;
  }

  if (typeof description !== "string" || !description.trim()) {
    res.status(400).json({ error: "description 必填" });
    return;
  }

  if (typeof product_name !== "string" || !product_name.trim()) {
    res.status(400).json({ error: "product_name 必填" });
    return;
  }

  if (evidence_image_urls !== undefined) {
    if (!Array.isArray(evidence_image_urls)) {
      res.status(400).json({ error: "evidence_image_urls 必须是数组" });
      return;
    }
    if (evidence_image_urls.length > 3) {
      res.status(400).json({ error: "最多上传 3 张凭证" });
      return;
    }
  }

  try {
    const ticket = createComplaintTicket({
      user_id: req.authUserId!,
      complaint_type,
      description: description.trim(),
      product_id: typeof product_id === "string" ? product_id : null,
      product_name: product_name.trim(),
      purchase_id: typeof purchase_id === "string" ? purchase_id : null,
      chat_session_id: typeof chat_session_id === "string" ? chat_session_id : null,
      evidence_image_urls: evidence_image_urls as string[] | undefined,
      store_id: typeof store_id === "string" ? store_id : undefined,
    });
    res.status(201).json({ ticket });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "创建工单失败",
    });
  }
});

router.post("/tickets/:ticketId/evidence", (req, res) => {
  const { image_url } = req.body ?? {};
  if (typeof image_url !== "string" || !image_url.trim()) {
    res.status(400).json({ error: "image_url 必填" });
    return;
  }

  try {
    addComplaintEvidence(req.params.ticketId, req.authUserId!, image_url.trim());
    const ticket = getComplaintTicket(req.params.ticketId, req.authUserId!);
    res.json({ ticket });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "上传凭证失败",
    });
  }
});

router.post("/tickets/:ticketId/cancel", (req, res) => {
  try {
    const ticket = cancelComplaintTicket(req.params.ticketId, req.authUserId!);
    res.json({ ticket });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "撤销失败",
    });
  }
});

router.post("/tickets/:ticketId/satisfaction", (req, res) => {
  const { score, comment } = req.body ?? {};
  if (typeof score !== "number") {
    res.status(400).json({ error: "score 必填" });
    return;
  }

  try {
    const ticket = submitComplaintSatisfaction({
      ticket_id: req.params.ticketId,
      user_id: req.authUserId!,
      score,
      comment: typeof comment === "string" ? comment : undefined,
    });
    res.json({ ticket });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "提交评价失败",
    });
  }
});

export default router;
