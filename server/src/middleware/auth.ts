import type { NextFunction, Request, Response } from "express";
import { resolveSession } from "../services/authSessions.js";

declare module "express-serve-static-core" {
  interface Request {
    authUserId?: string;
    sessionToken?: string;
  }
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) {
    const token = header.slice("Bearer ".length).trim();
    try {
      const session = resolveSession(token);
      if (session) {
        req.authUserId = session.user_id;
        req.sessionToken = session.session_token;
      }
    } catch (err) {
      console.warn("[auth] session lookup failed:", err);
    }
  }
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.authUserId) {
    res.status(401).json({ error: "请先登录" });
    return;
  }
  next();
}

export function resolveActingUserId(
  req: Request,
  suppliedUserId: string | undefined
): string | null {
  if (req.authUserId) {
    return req.authUserId;
  }
  return suppliedUserId ?? null;
}

export function assertUserAccess(
  req: Request,
  res: Response,
  suppliedUserId: string
): boolean {
  if (req.authUserId && req.authUserId !== suppliedUserId) {
    res.status(403).json({ error: "无权操作该用户数据" });
    return false;
  }
  return true;
}
