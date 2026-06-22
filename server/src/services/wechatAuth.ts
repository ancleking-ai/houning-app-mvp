import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";
import { mergeUserData } from "./accountMerge.js";
import { createSession, type AuthSession } from "./authSessions.js";
import {
  createUser,
  getUserById,
  getUserByWechatOpenId,
  linkWechatToUser,
  type User,
} from "./users.js";

export interface WechatIdentity {
  openid: string;
  unionid: string | null;
  session_key?: string;
  nickname?: string;
  avatar_url?: string;
  mode: "mock" | "live";
}

export interface WechatLoginResult {
  user: User;
  session: AuthSession;
  merged: boolean;
  wechat_mode: "mock" | "live";
}

function isWechatConfigured(): boolean {
  return Boolean(process.env.WECHAT_APP_ID && process.env.WECHAT_APP_SECRET);
}

async function exchangeWechatCode(code: string): Promise<WechatIdentity> {
  const appId = process.env.WECHAT_APP_ID;
  const appSecret = process.env.WECHAT_APP_SECRET;

  if (!appId || !appSecret) {
    throw new Error("未配置 WECHAT_APP_ID / WECHAT_APP_SECRET");
  }

  const url = new URL("https://api.weixin.qq.com/sns/jscode2session");
  url.searchParams.set("appid", appId);
  url.searchParams.set("secret", appSecret);
  url.searchParams.set("js_code", code);
  url.searchParams.set("grant_type", "authorization_code");

  const response = await fetch(url);
  const body = (await response.json()) as {
    openid?: string;
    unionid?: string;
    session_key?: string;
    errcode?: number;
    errmsg?: string;
  };

  if (!body.openid) {
    throw new Error(body.errmsg ?? "微信登录失败");
  }

  return {
    openid: body.openid,
    unionid: body.unionid ?? null,
    session_key: body.session_key,
    mode: "live",
  };
}

function mockWechatIdentity(code: string): WechatIdentity {
  const trimmed = code.trim();
  const openid =
    trimmed.startsWith("mock_openid_") || trimmed.startsWith("oMock")
      ? trimmed
      : `oMock_${trimmed.replace(/^mock_?/i, "") || randomUUID().slice(0, 8)}`;

  const nickname = `微信用户${openid.slice(-4)}`;

  return {
    openid,
    unionid: null,
    nickname,
    avatar_url: undefined,
    mode: "mock",
  };
}

async function resolveWechatIdentity(code: string): Promise<WechatIdentity> {
  if (isWechatConfigured() && !code.startsWith("mock")) {
    return exchangeWechatCode(code);
  }
  return mockWechatIdentity(code);
}

export function getWechatMode(): "mock" | "live" {
  return isWechatConfigured() ? "live" : "mock";
}

export async function loginWithWechat(input: {
  code: string;
  merge_user_id?: string;
  nickname?: string;
  avatar_url?: string;
}): Promise<WechatLoginResult> {
  const identity = await resolveWechatIdentity(input.code);
  const nickname = input.nickname ?? identity.nickname ?? null;
  const avatar_url = input.avatar_url ?? identity.avatar_url ?? null;

  let merged = false;
  let user = getUserByWechatOpenId(identity.openid);

  if (user && input.merge_user_id && input.merge_user_id !== user.user_id) {
    mergeUserData(input.merge_user_id, user.user_id);
    merged = true;
  } else if (!user && input.merge_user_id) {
    const anonymous = getUserById(input.merge_user_id);
    if (anonymous && !anonymous.wechat_openid) {
      user = linkWechatToUser(input.merge_user_id, {
        openid: identity.openid,
        unionid: identity.unionid,
        nickname,
        avatar_url,
      });
    }
  }

  if (!user) {
    user = createUser(2, {
      auth_provider: "wechat",
      wechat_openid: identity.openid,
      wechat_unionid: identity.unionid,
      wechat_nickname: nickname,
      wechat_avatar_url: avatar_url,
    });
  } else if (nickname || avatar_url) {
    const linked = linkWechatToUser(user.user_id, {
      openid: identity.openid,
      unionid: identity.unionid,
      nickname: nickname ?? user.wechat_nickname,
      avatar_url: avatar_url ?? user.wechat_avatar_url,
    });
    if (linked) {
      user = linked;
    }
  }

  const session = createSession(user!.user_id);

  return {
    user: user!,
    session,
    merged,
    wechat_mode: identity.mode,
  };
}

export function getWechatTouser(userId: string): string {
  const row = getDb()
    .prepare(`SELECT wechat_openid FROM users WHERE user_id = ?`)
    .get(userId) as { wechat_openid: string | null } | undefined;

  return row?.wechat_openid ?? userId;
}
