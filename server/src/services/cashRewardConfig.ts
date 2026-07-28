import { getDb } from "../db/connection.js";
import {
  CASH_REWARD_COUPON_DISCOUNT,
  CASH_REWARD_COUPON_MIN_SPEND,
  CASH_REWARD_COUPON_TITLE,
  CASH_REWARD_TASKS,
  CASH_REWARD_WITHDRAW_THRESHOLD,
  CHECKIN_BASE_REWARDS,
  MAX_SHARE_HELPS_PER_DAY,
  SHARE_BOOST_YUAN,
} from "../constants/cashRewards.js";

export const META_CASH_REWARD_CONFIG = "cash_reward_config";

export interface CashRewardConfig {
  withdraw_threshold: number;
  coupon_discount: number;
  coupon_min_spend: number;
  coupon_title: string;
  checkin_base_rewards: number[];
  share_boost_yuan: number;
  max_share_helps_per_day: number;
  initial_balance_min: number;
  initial_balance_max: number;
  task_rewards: Record<string, number>;
  updated_at: string | null;
}

export interface CashRewardConfigTaskRow {
  task_id: string;
  title: string;
  description: string;
  reward_yuan: number;
}

export interface CashRewardAdminConfigView extends CashRewardConfig {
  is_custom: boolean;
  tasks: CashRewardConfigTaskRow[];
  stats: {
    wallet_count: number;
    checkins_today: number;
    withdrawals_total: number;
    share_helps_today: number;
  };
}

let cachedConfig: CashRewardConfig | null = null;

function nowIso(): string {
  return new Date().toISOString();
}

function roundYuan(value: number): number {
  return Math.round(value * 100) / 100;
}

export function getDefaultCashRewardConfig(): CashRewardConfig {
  const task_rewards: Record<string, number> = {};
  for (const task of CASH_REWARD_TASKS) {
    task_rewards[task.task_id] = task.reward_yuan;
  }
  return {
    withdraw_threshold: CASH_REWARD_WITHDRAW_THRESHOLD,
    coupon_discount: CASH_REWARD_COUPON_DISCOUNT,
    coupon_min_spend: CASH_REWARD_COUPON_MIN_SPEND,
    coupon_title: CASH_REWARD_COUPON_TITLE,
    checkin_base_rewards: [...CHECKIN_BASE_REWARDS],
    share_boost_yuan: SHARE_BOOST_YUAN,
    max_share_helps_per_day: MAX_SHARE_HELPS_PER_DAY,
    initial_balance_min: 12.8,
    initial_balance_max: 18.3,
    task_rewards,
    updated_at: null,
  };
}

function readMetaRaw(): string | null {
  const row = getDb()
    .prepare(`SELECT meta_value FROM app_meta WHERE meta_key = ?`)
    .get(META_CASH_REWARD_CONFIG) as { meta_value: string } | undefined;
  return row?.meta_value ?? null;
}

function writeMetaRaw(value: string): void {
  getDb()
    .prepare(
      `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)
       ON CONFLICT(meta_key) DO UPDATE SET meta_value = excluded.meta_value`
    )
    .run(META_CASH_REWARD_CONFIG, value);
}

function normalizeRewards(raw: unknown, fallback: number[]): number[] {
  if (!Array.isArray(raw) || raw.length !== 7) {
    return [...fallback];
  }
  const parsed = raw.map((value) => Number(value));
  if (parsed.some((value) => !Number.isFinite(value) || value <= 0)) {
    return [...fallback];
  }
  return parsed.map(roundYuan);
}

function normalizeTaskRewards(raw: unknown, fallback: Record<string, number>): Record<string, number> {
  const defaults = getDefaultCashRewardConfig().task_rewards;
  const merged = { ...defaults, ...fallback };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return merged;
  }
  for (const task of CASH_REWARD_TASKS) {
    const value = (raw as Record<string, unknown>)[task.task_id];
    if (typeof value === "number" && Number.isFinite(value) && value > 0) {
      merged[task.task_id] = roundYuan(value);
    }
  }
  return merged;
}

function parseStoredConfig(raw: string | null): CashRewardConfig | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<CashRewardConfig>;
    const defaults = getDefaultCashRewardConfig();
    return {
      withdraw_threshold:
        typeof parsed.withdraw_threshold === "number"
          ? parsed.withdraw_threshold
          : defaults.withdraw_threshold,
      coupon_discount:
        typeof parsed.coupon_discount === "number"
          ? parsed.coupon_discount
          : defaults.coupon_discount,
      coupon_min_spend:
        typeof parsed.coupon_min_spend === "number"
          ? parsed.coupon_min_spend
          : defaults.coupon_min_spend,
      coupon_title:
        typeof parsed.coupon_title === "string" && parsed.coupon_title.trim()
          ? parsed.coupon_title.trim()
          : defaults.coupon_title,
      checkin_base_rewards: normalizeRewards(
        parsed.checkin_base_rewards,
        defaults.checkin_base_rewards
      ),
      share_boost_yuan:
        typeof parsed.share_boost_yuan === "number"
          ? parsed.share_boost_yuan
          : defaults.share_boost_yuan,
      max_share_helps_per_day:
        typeof parsed.max_share_helps_per_day === "number"
          ? Math.round(parsed.max_share_helps_per_day)
          : defaults.max_share_helps_per_day,
      initial_balance_min:
        typeof parsed.initial_balance_min === "number"
          ? parsed.initial_balance_min
          : defaults.initial_balance_min,
      initial_balance_max:
        typeof parsed.initial_balance_max === "number"
          ? parsed.initial_balance_max
          : defaults.initial_balance_max,
      task_rewards: normalizeTaskRewards(parsed.task_rewards, defaults.task_rewards),
      updated_at: typeof parsed.updated_at === "string" ? parsed.updated_at : null,
    };
  } catch {
    return null;
  }
}

export function invalidateCashRewardConfigCache(): void {
  cachedConfig = null;
}

export function getCashRewardConfig(): CashRewardConfig {
  if (cachedConfig) {
    return cachedConfig;
  }
  const stored = parseStoredConfig(readMetaRaw());
  cachedConfig = stored ?? getDefaultCashRewardConfig();
  return cachedConfig;
}

export function randomInitialBalanceFromConfig(config = getCashRewardConfig()): number {
  const min = Math.min(config.initial_balance_min, config.initial_balance_max);
  const max = Math.max(config.initial_balance_min, config.initial_balance_max);
  const base = min + Math.random() * (max - min);
  return roundYuan(base);
}

export function getTaskRewardMaxYuan(taskId: string, config = getCashRewardConfig()): number {
  return config.task_rewards[taskId] ?? CASH_REWARD_TASKS.find((t) => t.task_id === taskId)?.reward_yuan ?? 0;
}

function randomRewardInRange(minYuan: number, maxYuan: number): number {
  const min = Math.min(minYuan, maxYuan);
  const max = Math.max(minYuan, maxYuan);
  if (max <= min) {
    return roundYuan(max);
  }
  return roundYuan(min + Math.random() * (max - min));
}

/** 签到随机红包：Admin 配置为当日上限，实际在区间内随机 */
export function randomCheckinRewardYuan(streakDayIndex: number, config = getCashRewardConfig()): number {
  const max = config.checkin_base_rewards[streakDayIndex] ?? config.checkin_base_rewards[0] ?? 0.32;
  const floorRatio = Math.min(0.75, 0.38 + streakDayIndex * 0.05);
  const min = Math.max(0.05, roundYuan(max * floorRatio));
  return randomRewardInRange(min, max);
}

/** 任务随机红包：Admin 配置为任务上限，领取时在区间内随机 */
export function randomTaskRewardYuan(taskId: string, config = getCashRewardConfig()): number {
  const max = getTaskRewardMaxYuan(taskId, config);
  const min = Math.max(0.05, roundYuan(max * 0.35));
  return randomRewardInRange(min, max);
}

/** 好友助力随机红包：Admin 配置为单次上限 */
export function randomShareBoostYuan(config = getCashRewardConfig()): number {
  const max = config.share_boost_yuan;
  const min = Math.max(0.05, roundYuan(max * 0.35));
  return randomRewardInRange(min, max);
}

function getConfigStats() {
  const db = getDb();
  const today = new Date();
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, "0");
  const d = String(today.getDate()).padStart(2, "0");
  const dateKey = `${y}-${m}-${d}`;

  const walletRow = db
    .prepare(`SELECT COUNT(*) AS count FROM cash_reward_wallets`)
    .get() as { count: number };
  const checkinRow = db
    .prepare(`SELECT COUNT(*) AS count FROM cash_reward_checkins WHERE checkin_date = ?`)
    .get(dateKey) as { count: number };
  const withdrawalRow = db
    .prepare(`SELECT COUNT(*) AS count FROM cash_reward_withdrawals`)
    .get() as { count: number };
  const shareRow = db
    .prepare(`SELECT COUNT(*) AS count FROM cash_reward_share_helps WHERE help_date = ?`)
    .get(dateKey) as { count: number };

  return {
    wallet_count: walletRow.count,
    checkins_today: checkinRow.count,
    withdrawals_total: withdrawalRow.count,
    share_helps_today: shareRow.count,
  };
}

export function getCashRewardAdminConfig(): CashRewardAdminConfigView {
  const isCustom = Boolean(readMetaRaw());
  const config = getCashRewardConfig();
  const tasks = CASH_REWARD_TASKS.map((task) => ({
    task_id: task.task_id,
    title: task.title,
    description: task.description,
    reward_yuan: getTaskRewardMaxYuan(task.task_id, config),
  }));
  return {
    ...config,
    is_custom: isCustom,
    tasks,
    stats: getConfigStats(),
  };
}

export function validateCashRewardConfigPatch(
  patch: Partial<CashRewardConfig>
): string | null {
  if (patch.withdraw_threshold !== undefined) {
    const value = Number(patch.withdraw_threshold);
    if (!Number.isFinite(value) || value < 5 || value > 100) {
      return "提现门槛须在 5–100 元之间";
    }
  }
  if (patch.coupon_discount !== undefined) {
    const value = Number(patch.coupon_discount);
    if (!Number.isFinite(value) || value < 1 || value > 50) {
      return "兑换券面额须在 1–50 元之间";
    }
  }
  if (patch.coupon_min_spend !== undefined) {
    const value = Number(patch.coupon_min_spend);
    if (!Number.isFinite(value) || value < 1 || value > 500) {
      return "兑换券门槛须在 1–500 元之间";
    }
  }
  if (patch.coupon_title !== undefined) {
    if (typeof patch.coupon_title !== "string" || !patch.coupon_title.trim()) {
      return "兑换券名称不能为空";
    }
    if (patch.coupon_title.trim().length > 40) {
      return "兑换券名称最多 40 字";
    }
  }
  if (patch.checkin_base_rewards !== undefined) {
    if (!Array.isArray(patch.checkin_base_rewards) || patch.checkin_base_rewards.length !== 7) {
      return "7 日签到奖励须为 7 个数字";
    }
    for (const value of patch.checkin_base_rewards) {
      const num = Number(value);
      if (!Number.isFinite(num) || num < 0.01 || num > 5) {
        return "每日签到随机上限须在 0.01–5 元之间";
      }
    }
  }
  if (patch.share_boost_yuan !== undefined) {
    const value = Number(patch.share_boost_yuan);
    if (!Number.isFinite(value) || value < 0.01 || value > 2) {
      return "好友助力随机上限须在 0.01–2 元之间";
    }
  }
  if (patch.max_share_helps_per_day !== undefined) {
    const value = Number(patch.max_share_helps_per_day);
    if (!Number.isInteger(value) || value < 1 || value > 20) {
      return "每日助力上限须在 1–20 次之间";
    }
  }
  if (patch.initial_balance_min !== undefined || patch.initial_balance_max !== undefined) {
    const min = Number(patch.initial_balance_min ?? getCashRewardConfig().initial_balance_min);
    const max = Number(patch.initial_balance_max ?? getCashRewardConfig().initial_balance_max);
    if (!Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max > 30 || min > max) {
      return "初始红包区间无效（0–30 元，且 min ≤ max）";
    }
  }
  if (patch.task_rewards !== undefined) {
    if (typeof patch.task_rewards !== "object" || patch.task_rewards === null) {
      return "task_rewards 格式无效";
    }
    for (const [taskId, value] of Object.entries(patch.task_rewards)) {
      if (!CASH_REWARD_TASKS.some((task) => task.task_id === taskId)) {
        return `未知任务：${taskId}`;
      }
      const num = Number(value);
      if (!Number.isFinite(num) || num < 0.01 || num > 5) {
        return `任务 ${taskId} 随机上限须在 0.01–5 元之间`;
      }
    }
  }

  const merged = { ...getCashRewardConfig(), ...patch };
  if (merged.coupon_min_spend < merged.coupon_discount) {
    return "兑换券使用门槛不能低于面额";
  }
  return null;
}

export function updateCashRewardConfig(
  patch: Partial<CashRewardConfig>
): CashRewardAdminConfigView {
  const error = validateCashRewardConfigPatch(patch);
  if (error) {
    throw new Error(error);
  }

  const current = getCashRewardConfig();
  const next: CashRewardConfig = {
    withdraw_threshold:
      patch.withdraw_threshold !== undefined
        ? roundYuan(Number(patch.withdraw_threshold))
        : current.withdraw_threshold,
    coupon_discount:
      patch.coupon_discount !== undefined
        ? roundYuan(Number(patch.coupon_discount))
        : current.coupon_discount,
    coupon_min_spend:
      patch.coupon_min_spend !== undefined
        ? roundYuan(Number(patch.coupon_min_spend))
        : current.coupon_min_spend,
    coupon_title:
      patch.coupon_title !== undefined ? patch.coupon_title.trim() : current.coupon_title,
    checkin_base_rewards:
      patch.checkin_base_rewards !== undefined
        ? patch.checkin_base_rewards.map((value) => roundYuan(Number(value)))
        : [...current.checkin_base_rewards],
    share_boost_yuan:
      patch.share_boost_yuan !== undefined
        ? roundYuan(Number(patch.share_boost_yuan))
        : current.share_boost_yuan,
    max_share_helps_per_day:
      patch.max_share_helps_per_day !== undefined
        ? Math.round(Number(patch.max_share_helps_per_day))
        : current.max_share_helps_per_day,
    initial_balance_min:
      patch.initial_balance_min !== undefined
        ? roundYuan(Number(patch.initial_balance_min))
        : current.initial_balance_min,
    initial_balance_max:
      patch.initial_balance_max !== undefined
        ? roundYuan(Number(patch.initial_balance_max))
        : current.initial_balance_max,
    task_rewards:
      patch.task_rewards !== undefined
        ? { ...current.task_rewards, ...Object.fromEntries(
            Object.entries(patch.task_rewards).map(([k, v]) => [k, roundYuan(Number(v))])
          ) }
        : { ...current.task_rewards },
    updated_at: nowIso(),
  };

  writeMetaRaw(JSON.stringify(next));
  cachedConfig = next;
  return getCashRewardAdminConfig();
}

export function resetCashRewardConfig(): CashRewardAdminConfigView {
  getDb().prepare(`DELETE FROM app_meta WHERE meta_key = ?`).run(META_CASH_REWARD_CONFIG);
  cachedConfig = null;
  return getCashRewardAdminConfig();
}
