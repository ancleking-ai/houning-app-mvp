import type { NextFunction, Request, Response } from "express";

const POS_HEADER = "x-pos-token";

export function getPosCashierToken(): string | null {
  const token =
    process.env.POS_CASHIER_TOKEN?.trim() ||
    process.env.POS_API_KEY?.trim() ||
    null;
  if (token) {
    return token;
  }
  if (process.env.NODE_ENV !== "production") {
    return "houning-pos-dev";
  }
  return null;
}

export function requirePosAuth(req: Request, res: Response, next: NextFunction): void {
  const configured = getPosCashierToken();
  if (!configured) {
    res.status(503).json({
      error: "未配置 POS_CASHIER_TOKEN 或 POS_API_KEY",
    });
    return;
  }

  const authHeader = req.header("authorization");
  const bearer =
    authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
  const supplied =
    req.header(POS_HEADER) ??
    bearer ??
    (typeof req.body?.pos_token === "string" ? req.body.pos_token : null);

  if (!supplied || supplied !== configured) {
    res.status(401).json({ error: "收银台口令无效" });
    return;
  }

  next();
}

export function isPosCashierConfigured(): boolean {
  return Boolean(getPosCashierToken());
}
