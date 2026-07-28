import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";
import {
  CASH_REWARD_TASKS,
  buildCheckinCalendar,
  careLoopCheckinCalendarHeadline,
  checkinCalendarHeadline,
  decodeCashShareRef,
  encodeCashShareRef,
  todayDateKey,
  yesterdayDateKey,
  type CashRewardTaskDef,
  type CheckinCalendarDay,
} from "../constants/cashRewards.js";
import {
  getCashRewardConfig,
  randomCheckinRewardYuan,
  randomShareBoostYuan,
  randomTaskRewardYuan,
  randomInitialBalanceFromConfig,
} from "./cashRewardConfig.js";
import { getCareLoopConfig } from "./careLoopConfig.js";
import { applyCareLoopReward } from "./careLoopJarCredit.js";
import { evaluateCareBadgesAfterCheckin } from "./careBadges.js";
import { getActiveCareGoal } from "./careSavings.js";
import { getPendingYuan } from "./careSavingsPending.js";
import { issueMemberCoupon } from "./plazaCoupons.js";
import type { MemberBadge } from "./plazaBadges.js";
import { getUserById } from "./users.js";

export interface CashRewardWallet {
  user_id: string;
  balance_yuan: number;
  total_earned_yuan: number;
  streak_days: number;
  last_checkin_date: string | null;
  withdraw_count: number;
  checked_in_today: boolean;
  withdraw_threshold: number;
  can_withdraw: boolean;
  remaining_to_withdraw: number;
}

export interface CashRewardTaskStatus {
  task_id: string;
  title: string;
  description: string;
  link_path: string;
  completed_today: boolean;
  claimed_today: boolean;
  eligible: boolean;
}

export interface CashRewardShareStatus {
  share_ref: string;
  share_path: string;
  max_helps_per_day: number;
  helps_received_today: number;
  remaining_helps_today: number;
}

export interface CashRewardStatus {
  wallet: CashRewardWallet;
  checkin_calendar: CheckinCalendarDay[];
  checkin_calendar_headline: string;
  share: CashRewardShareStatus;
  tasks: CashRewardTaskStatus[];
  disclaimer: string;
  coupon_preview: {
    discount_yuan: number;
    min_spend_yuan: number;
    title: string;
  };
  care_loop?: CashRewardCareLoopView;
}

export interface CashRewardCareLoopView {
  enabled: boolean;
  ui_skin: "care_loop" | "classic_cash";
  pending_yuan: number;
  jar_progress_yuan: number;
  jar_target_yuan: number;
  progress_pct: number;
  beneficiary_label: string | null;
  jar_headline: string;
  checkin_page_title: string;
  wallet_action_label: string;
}

export interface CashRewardCheckinResult {
  wallet: CashRewardWallet;
  reward_yuan: number;
  streak_day: number;
  balance_before: number;
  balance_after: number;
  jar_credited_yuan: number;
  wallet_credited_yuan: number;
  care_headline: string;
  badge_unlocked?: MemberBadge | null;
}

export interface CashRewardTaskClaimResult {
  wallet: CashRewardWallet;
  reward_yuan: number;
  balance_before: number;
  balance_after: number;
  jar_credited_yuan: number;
  wallet_credited_yuan: number;
  care_headline: string;
  badge_unlocked?: MemberBadge | null;
}

function nowIso(): string {
  return new Date().toISOString();
}

function roundYuan(value: number): number {
  return Math.round(value * 100) / 100;
}

function getWalletRow(userId: string) {
  return getDb()
    .prepare(`SELECT * FROM cash_reward_wallets WHERE user_id = ?`)
    .get(userId) as
    | {
        user_id: string;
        balance_yuan: number;
        total_earned_yuan: number;
        streak_days: number;
        last_checkin_date: string | null;
        withdraw_count: number;
        initialized: number;
        created_at: string;
        updated_at: string;
      }
    | undefined;
}

function ensureWallet(userId: string) {
  const existing = getWalletRow(userId);
  if (existing) {
    return existing;
  }
  const created_at = nowIso();
  const balance = randomInitialBalanceFromConfig();
  getDb()
    .prepare(
      `INSERT INTO cash_reward_wallets (
         user_id, balance_yuan, total_earned_yuan, streak_days,
         last_checkin_date, withdraw_count, initialized, created_at, updated_at
       ) VALUES (
         @user_id, @balance_yuan, @total_earned_yuan, 0,
         NULL, 0, 1, @created_at, @updated_at
       )`
    )
    .run({
      user_id: userId,
      balance_yuan: balance,
      total_earned_yuan: balance,
      created_at,
      updated_at: created_at,
    });
  return getWalletRow(userId)!;
}

function hasCheckinToday(userId: string, dateKey: string): boolean {
  const row = getDb()
    .prepare(
      `SELECT 1 FROM cash_reward_checkins WHERE user_id = ? AND checkin_date = ?`
    )
    .get(userId, dateKey);
  return Boolean(row);
}

function hasTaskClaimToday(userId: string, taskId: string, dateKey: string): boolean {
  const row = getDb()
    .prepare(
      `SELECT 1 FROM cash_reward_task_completions
       WHERE user_id = ? AND task_id = ? AND task_date = ?`
    )
    .get(userId, taskId, dateKey);
  return Boolean(row);
}

function isTaskEligible(userId: string, task: CashRewardTaskDef, dateKey: string): boolean {
  const db = getDb();

  if (task.event_name) {
    if (task.event_name === "product_toggled") {
      const cartRow = db
        .prepare(
          `SELECT COUNT(*) AS n FROM analytics_events
           WHERE user_id = ? AND event_name = 'product_toggled'
             AND date(created_at, 'localtime') = ?
             AND properties LIKE '%"selected":true%'`
        )
        .get(userId, dateKey) as { n: number };
      return cartRow.n > 0;
    }
    const row = db
      .prepare(
        `SELECT COUNT(*) AS n FROM analytics_events
         WHERE user_id = ? AND event_name = ?
           AND date(created_at, 'localtime') = ?`
      )
      .get(userId, task.event_name, dateKey) as { n: number };
    return row.n > 0;
  }

  if (task.page_prefix) {
    const prefix = task.page_prefix;
    const rows = db
      .prepare(
        `SELECT path FROM analytics_events
         WHERE user_id = ? AND event_name = 'page_view'
           AND date(created_at, 'localtime') = ?`
      )
      .all(userId, dateKey) as { path: string | null }[];

    return rows.some((row) => {
      const path = row.path ?? "";
      if (prefix === "/") {
        return path === "/" || path === "";
      }
      return path.startsWith(prefix);
    });
  }

  return false;
}

function mapWallet(userId: string, row: NonNullable<ReturnType<typeof getWalletRow>>): CashRewardWallet {
  const today = todayDateKey();
  const balance = roundYuan(row.balance_yuan);
  const threshold = getCashRewardConfig().withdraw_threshold;
  return {
    user_id: userId,
    balance_yuan: balance,
    total_earned_yuan: roundYuan(row.total_earned_yuan),
    streak_days: row.streak_days,
    last_checkin_date: row.last_checkin_date,
    withdraw_count: row.withdraw_count,
    checked_in_today: hasCheckinToday(userId, today),
    withdraw_threshold: threshold,
    can_withdraw: balance >= threshold,
    remaining_to_withdraw: roundYuan(Math.max(0, threshold - balance)),
  };
}

function buildTaskStatuses(userId: string, dateKey: string): CashRewardTaskStatus[] {
  const careLoop = getCareLoopConfig();
  const useCareLoop = careLoop.enabled && careLoop.ui_skin === "care_loop";

  return CASH_REWARD_TASKS.map((task) => {
    const eligible = isTaskEligible(userId, task, dateKey);
    const claimed = hasTaskClaimToday(userId, task.task_id, dateKey);
    return {
      task_id: task.task_id,
      title: useCareLoop && task.care_loop_title ? task.care_loop_title : task.title,
      description:
        useCareLoop && task.care_loop_description ? task.care_loop_description : task.description,
      link_path:
        useCareLoop && task.care_loop_link_path ? task.care_loop_link_path : task.link_path,
      completed_today: eligible,
      claimed_today: claimed,
      eligible: eligible && !claimed,
    };
  });
}

function buildCareLoopView(userId: string): CashRewardCareLoopView | undefined {
  const config = getCareLoopConfig();
  if (!config.enabled) {
    return undefined;
  }

  const goal = getActiveCareGoal(userId);
  const pending_yuan = getPendingYuan(userId);
  const progress_yuan = goal?.progress_yuan ?? 0;
  const target_yuan = goal?.target_yuan ?? 0;
  const progress_pct = goal?.progress_pct ?? 0;
  const beneficiary_label = goal?.beneficiary_label ?? null;

  let jar_headline = "设个心意目标，签到心意就能攒进罐里";
  if (goal?.status === "unlocked") {
    jar_headline = `送给${goal.beneficiary_label}的礼物已攒满`;
  } else if (goal) {
    jar_headline = `已为${goal.beneficiary_label}攒入 ¥${progress_yuan.toFixed(2)}`;
  } else if (pending_yuan > 0) {
    jar_headline = `已有 ¥${pending_yuan.toFixed(2)} 心意暂存，选目标后自动并入`;
  }

  return {
    enabled: config.enabled,
    ui_skin: config.ui_skin,
    pending_yuan,
    jar_progress_yuan: progress_yuan,
    jar_target_yuan: target_yuan,
    progress_pct,
    beneficiary_label,
    jar_headline,
    checkin_page_title: config.copy.checkin_page_title,
    wallet_action_label: config.copy.wallet_action_label,
  };
}

function countShareHelpsToday(beneficiaryUserId: string, dateKey: string): number {
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS count FROM cash_reward_share_helps
       WHERE beneficiary_user_id = ? AND help_date = ?`
    )
    .get(beneficiaryUserId, dateKey) as { count: number };
  return row.count;
}

function buildShareStatus(userId: string, dateKey: string): CashRewardShareStatus {
  const config = getCashRewardConfig();
  const share_ref = encodeCashShareRef(userId);
  const helps_received_today = countShareHelpsToday(userId, dateKey);
  return {
    share_ref,
    share_path: `/cash-checkin?ref=${share_ref}`,
    max_helps_per_day: config.max_share_helps_per_day,
    helps_received_today,
    remaining_helps_today: Math.max(0, config.max_share_helps_per_day - helps_received_today),
  };
}

function buildCalendarForWallet(userId: string, row: NonNullable<ReturnType<typeof getWalletRow>>) {
  const config = getCashRewardConfig();
  const careLoop = getCareLoopConfig();
  const wallet = mapWallet(userId, row);
  const checkin_calendar = buildCheckinCalendar({
    streak_days: wallet.streak_days,
    checked_in_today: wallet.checked_in_today,
    last_checkin_date: wallet.last_checkin_date,
    checkin_rewards: config.checkin_base_rewards,
  });
  const checkin_calendar_headline =
    careLoop.enabled && careLoop.ui_skin === "care_loop"
      ? careLoopCheckinCalendarHeadline({
          calendar: checkin_calendar,
          checked_in_today: wallet.checked_in_today,
          streak_days: wallet.streak_days,
        })
      : checkinCalendarHeadline(checkin_calendar, wallet.checked_in_today);
  return {
    checkin_calendar,
    checkin_calendar_headline,
  };
}

export function getCashRewardStatus(userId: string): CashRewardStatus {
  if (!getUserById(userId)) {
    throw new Error("用户不存在");
  }
  const config = getCashRewardConfig();
  const row = ensureWallet(userId);
  const today = todayDateKey();
  const calendar = buildCalendarForWallet(userId, row);
  return {
    wallet: mapWallet(userId, row),
    checkin_calendar: calendar.checkin_calendar,
    checkin_calendar_headline: calendar.checkin_calendar_headline,
    share: buildShareStatus(userId, today),
    tasks: buildTaskStatuses(userId, today),
    disclaimer:
      "活动红包为超市消费券形式，满额后可兑换店内优惠券，非微信/银行卡直接打款。最终解释权归厚宁生活超市所有。",
    coupon_preview: {
      discount_yuan: config.coupon_discount,
      min_spend_yuan: config.coupon_min_spend,
      title: config.coupon_title,
    },
    care_loop: buildCareLoopView(userId),
  };
}

export function performDailyCheckin(userId: string): CashRewardCheckinResult {
  if (!getUserById(userId)) {
    throw new Error("用户不存在");
  }

  const config = getCashRewardConfig();
  const today = todayDateKey();
  if (hasCheckinToday(userId, today)) {
    throw new Error("今日已签到，明天再来吧");
  }

  const row = ensureWallet(userId);
  const balance_before = roundYuan(row.balance_yuan);

  let streak = 1;
  if (row.last_checkin_date === yesterdayDateKey()) {
    streak = row.streak_days + 1;
  }

  const rewards = config.checkin_base_rewards;
  const streakIndex = (streak - 1) % rewards.length;
  const reward_yuan = randomCheckinRewardYuan(streakIndex, config);
  const checkin_id = randomUUID();
  const loopCredit = applyCareLoopReward({
    userId,
    reward_yuan,
    streak_day: streak,
    source_type: "checkin",
    source_ref: checkin_id,
  });
  const wallet_credit = loopCredit.wallet_credited_yuan;
  const balance_after = roundYuan(balance_before + wallet_credit);
  const updated_at = nowIso();

  const jar_track_yuan = loopCredit.jar_credited_yuan + loopCredit.pending_added_yuan;

  getDb()
    .prepare(
      `INSERT INTO cash_reward_checkins (
         checkin_id, user_id, checkin_date, reward_yuan, streak_day,
         jar_credited_yuan, wallet_credited_yuan, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      checkin_id,
      userId,
      today,
      reward_yuan,
      streak,
      jar_track_yuan,
      wallet_credit,
      updated_at
    );

  getDb()
    .prepare(
      `UPDATE cash_reward_wallets
       SET balance_yuan = @balance_yuan,
           total_earned_yuan = total_earned_yuan + @reward_yuan,
           streak_days = @streak_days,
           last_checkin_date = @last_checkin_date,
           updated_at = @updated_at
       WHERE user_id = @user_id`
    )
    .run({
      user_id: userId,
      balance_yuan: balance_after,
      reward_yuan,
      streak_days: streak,
      last_checkin_date: today,
      updated_at,
    });

  const badge_unlocked = evaluateCareBadgesAfterCheckin(userId, streak);

  return {
    wallet: mapWallet(userId, getWalletRow(userId)!),
    reward_yuan,
    streak_day: streak,
    balance_before,
    balance_after,
    jar_credited_yuan: jar_track_yuan,
    wallet_credited_yuan: wallet_credit,
    care_headline: loopCredit.care_headline,
    badge_unlocked,
  };
}

export function claimCashRewardTask(userId: string, taskId: string): CashRewardTaskClaimResult {
  const task = CASH_REWARD_TASKS.find((item) => item.task_id === taskId);
  if (!task) {
    throw new Error("任务不存在");
  }

  const today = todayDateKey();
  if (hasTaskClaimToday(userId, taskId, today)) {
    throw new Error("今日已领取该任务奖励");
  }
  if (!isTaskEligible(userId, task, today)) {
    throw new Error("任务尚未完成，请先完成对应操作");
  }

  const reward_yuan = randomTaskRewardYuan(taskId);
  const row = ensureWallet(userId);
  const balance_before = roundYuan(row.balance_yuan);
  const completion_id = randomUUID();
  const walletRow = getWalletRow(userId)!;
  const streak_day = walletRow.streak_days;
  const loopCredit = applyCareLoopReward({
    userId,
    reward_yuan,
    streak_day,
    source_type: "checkin_task",
    source_ref: completion_id,
  });
  const wallet_credit = loopCredit.wallet_credited_yuan;
  const balance_after = roundYuan(balance_before + wallet_credit);
  const updated_at = nowIso();

  getDb()
    .prepare(
      `INSERT INTO cash_reward_task_completions (
         completion_id, user_id, task_id, task_date, reward_yuan, created_at
       ) VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(completion_id, userId, taskId, today, reward_yuan, updated_at);

  getDb()
    .prepare(
      `UPDATE cash_reward_wallets
       SET balance_yuan = @balance_yuan,
           total_earned_yuan = total_earned_yuan + @reward_yuan,
           updated_at = @updated_at
       WHERE user_id = @user_id`
    )
    .run({
      user_id: userId,
      balance_yuan: balance_after,
      reward_yuan,
      updated_at,
    });

  return {
    wallet: mapWallet(userId, getWalletRow(userId)!),
    reward_yuan,
    balance_before,
    balance_after,
    jar_credited_yuan:
      loopCredit.jar_credited_yuan + loopCredit.pending_added_yuan,
    wallet_credited_yuan: wallet_credit,
    care_headline: loopCredit.care_headline,
  };
}

export function withdrawCashReward(userId: string): {
  wallet: CashRewardWallet;
  coupon: { code: string; title: string; discount_yuan: number; min_spend_yuan: number };
  withdrawn_yuan: number;
} {
  const config = getCashRewardConfig();
  const row = ensureWallet(userId);
  const balance = roundYuan(row.balance_yuan);
  if (balance < config.withdraw_threshold) {
    throw new Error(`未满 ${config.withdraw_threshold} 元，继续签到做任务加速吧`);
  }

  const coupon = issueMemberCoupon({
    user_id: userId,
    campaign_type: "cash_checkin",
    title: config.coupon_title,
    discount_yuan: config.coupon_discount,
    min_spend_yuan: config.coupon_min_spend,
    expires_days: 14,
  });

  const newBalance = randomInitialBalanceFromConfig(config);
  const updated_at = nowIso();
  const withdrawal_id = randomUUID();

  getDb()
    .prepare(
      `INSERT INTO cash_reward_withdrawals (
         withdrawal_id, user_id, amount_yuan, coupon_id, created_at
       ) VALUES (?, ?, ?, ?, ?)`
    )
    .run(withdrawal_id, userId, balance, coupon.coupon_id, updated_at);

  getDb()
    .prepare(
      `UPDATE cash_reward_wallets
       SET balance_yuan = @balance_yuan,
           withdraw_count = withdraw_count + 1,
           updated_at = @updated_at
       WHERE user_id = @user_id`
    )
    .run({
      user_id: userId,
      balance_yuan: newBalance,
      updated_at,
    });

  return {
    wallet: mapWallet(userId, getWalletRow(userId)!),
    coupon: {
      code: coupon.code,
      title: coupon.title,
      discount_yuan: coupon.discount_yuan,
      min_spend_yuan: coupon.min_spend_yuan,
    },
    withdrawn_yuan: balance,
  };
}

export function performShareHelp(
  helperUserId: string,
  shareRef: string
): {
  wallet: CashRewardWallet;
  beneficiary_user_id: string;
  boost_yuan: number;
  balance_before: number;
  balance_after: number;
  share: CashRewardShareStatus;
} {
  const config = getCashRewardConfig();
  const beneficiaryUserId = decodeCashShareRef(shareRef);
  if (!beneficiaryUserId) {
    throw new Error("助力链接无效");
  }
  if (!getUserById(beneficiaryUserId)) {
    throw new Error("好友不存在或已注销");
  }
  if (!getUserById(helperUserId)) {
    throw new Error("用户不存在");
  }
  if (helperUserId === beneficiaryUserId) {
    throw new Error("不能给自己助力哦");
  }

  const today = todayDateKey();
  if (countShareHelpsToday(beneficiaryUserId, today) >= config.max_share_helps_per_day) {
    throw new Error("好友今日助力已满，明天再来吧");
  }

  const existing = getDb()
    .prepare(
      `SELECT help_id FROM cash_reward_share_helps
       WHERE beneficiary_user_id = ? AND helper_user_id = ? AND help_date = ?`
    )
    .get(beneficiaryUserId, helperUserId, today);
  if (existing) {
    throw new Error("你今天已经帮 TA 助力过了");
  }

  ensureWallet(beneficiaryUserId);
  const row = getWalletRow(beneficiaryUserId)!;
  const balance_before = roundYuan(row.balance_yuan);
  const boost_yuan = randomShareBoostYuan(config);
  const balance_after = roundYuan(balance_before + boost_yuan);
  const updated_at = nowIso();

  getDb()
    .prepare(
      `INSERT INTO cash_reward_share_helps (
         help_id, beneficiary_user_id, helper_user_id, help_date, boost_yuan, created_at
       ) VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(randomUUID(), beneficiaryUserId, helperUserId, today, boost_yuan, updated_at);

  getDb()
    .prepare(
      `UPDATE cash_reward_wallets
       SET balance_yuan = @balance_yuan,
           total_earned_yuan = total_earned_yuan + @boost_yuan,
           updated_at = @updated_at
       WHERE user_id = @user_id`
    )
    .run({
      user_id: beneficiaryUserId,
      balance_yuan: balance_after,
      boost_yuan,
      updated_at,
    });

  return {
    wallet: mapWallet(beneficiaryUserId, getWalletRow(beneficiaryUserId)!),
    beneficiary_user_id: beneficiaryUserId,
    boost_yuan,
    balance_before,
    balance_after,
    share: buildShareStatus(beneficiaryUserId, today),
  };
}
