import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";
import { getUserById } from "./users.js";

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface AuthSession {
  session_token: string;
  user_id: string;
  expires_at: string;
  created_at: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

export function createSession(userId: string): AuthSession {
  if (!getUserById(userId)) {
    throw new Error(`用户 ${userId} 不存在`);
  }

  const session_token = randomUUID();
  const created_at = nowIso();
  const expires_at = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  getDb()
    .prepare(
      `INSERT INTO auth_sessions (session_token, user_id, expires_at, created_at)
       VALUES (@session_token, @user_id, @expires_at, @created_at)`
    )
    .run({ session_token, user_id: userId, expires_at, created_at });

  return { session_token, user_id: userId, expires_at, created_at };
}

export function resolveSession(token: string): AuthSession | null {
  const row = getDb()
    .prepare(
      `SELECT session_token, user_id, expires_at, created_at
       FROM auth_sessions
       WHERE session_token = ?`
    )
    .get(token) as AuthSession | undefined;

  if (!row) {
    return null;
  }

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    revokeSession(token);
    return null;
  }

  return row;
}

export function revokeSession(token: string): void {
  getDb()
    .prepare(`DELETE FROM auth_sessions WHERE session_token = ?`)
    .run(token);
}

export function revokeAllSessions(userId: string): void {
  getDb()
    .prepare(`DELETE FROM auth_sessions WHERE user_id = ?`)
    .run(userId);
}
