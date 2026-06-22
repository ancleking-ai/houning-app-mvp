import type { NextFunction, Request, Response } from "express";
import { requireAuth } from "./auth.js";
import { getUserById } from "../services/users.js";

export function requireWechatUser(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  requireAuth(req, res, () => {
    if (res.headersSent) {
      return;
    }

    const user = getUserById(req.authUserId!);
    if (!user) {
      res.status(404).json({ error: "用户不存在" });
      return;
    }

    if (user.auth_provider !== "wechat") {
      res.status(403).json({
        error: "ASSISTANT_WECHAT_REQUIRED",
        message: "使用小宁需要先微信登录",
      });
      return;
    }

    next();
  });
}

export function isAssistantEnabled(): boolean {
  return process.env.ASSISTANT_ENABLED !== "false";
}
