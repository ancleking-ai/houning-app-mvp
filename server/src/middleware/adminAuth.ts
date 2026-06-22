import type { NextFunction, Request, Response } from "express";

const ADMIN_HEADER = "x-admin-token";

export function getAdminToken(): string | null {
  const token = process.env.ADMIN_TOKEN?.trim();
  return token || null;
}

export function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const configured = getAdminToken();
  if (!configured) {
    res.status(503).json({
      error: "未配置 ADMIN_TOKEN，请在服务端 .env 中设置店长管理口令",
    });
    return;
  }

  const supplied =
    req.header(ADMIN_HEADER) ??
    (typeof req.body?.admin_token === "string" ? req.body.admin_token : null);

  if (!supplied || supplied !== configured) {
    res.status(401).json({ error: "店长口令无效" });
    return;
  }

  next();
}

export function isAdminConfigured(): boolean {
  return Boolean(getAdminToken());
}
