/**
 * 顾家情感闭环 · 完整 API 走查（PRD §13.1）
 *
 * 用法（项目根目录）: npm run demo:care-loop
 */
import { randomUUID } from "node:crypto";
import { loadEnvFiles } from "../loadEnv.js";
import { getDb, runSchema } from "../db/connection.js";
import { getUserById } from "../services/users.js";
import { bindPosMember } from "../services/posMember.js";
import { ingestPosTransaction } from "../services/posTransactions.js";
import {
  createCareGoal,
  creditCareJarFromActivity,
  getCareSavingsOverview,
  redeemCareGoalToCart,
} from "../services/careSavings.js";
import { getPendingYuan } from "../services/careSavingsPending.js";
import { getCareLoopOverview } from "../services/careLoopOverview.js";
import { getCareLoopConfig } from "../services/careLoopConfig.js";
import { performDailyCheckin } from "../services/cashRewards.js";
import { listCareUserBadges } from "../services/careBadges.js";
import { generateMockAssistantReply } from "../services/assistantMock.js";

loadEnvFiles();
runSchema();

const DEMO_USER_ID = "care_loop_demo";
const DEMO_NICKNAME = "闭环演示用户";
const DEMO_PHONE = "13900005678";
const TEMPLATE_ID = "for_parent_calcium";
const BENEFICIARY = "妈妈";

function nowIso(): string {
  return new Date().toISOString();
}

function dateKeyOffset(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

function logStep(n: number, title: string, detail?: string): void {
  console.log(`\n── Step ${n}: ${title} ──`);
  if (detail) {
    console.log(detail);
  }
}

function logOk(label: string, value: string | number | boolean): void {
  console.log(`  ✓ ${label}: ${value}`);
}

async function ensureDemoUser(): Promise<string> {
  const db = getDb();
  const existing = getUserById(DEMO_USER_ID);
  if (!existing) {
    const createdAt = nowIso();
    db.prepare(
      `INSERT INTO users (
         user_id, family_size, layout_preference, health_preferences,
         list_push_enabled, price_alert_enabled, auth_provider, wechat_openid, wechat_unionid,
         wechat_nickname, wechat_avatar_url, phone,
         pos_member_id, pos_member_card_no, pos_member_tier, pos_member_points,
         pos_pilot_store_id, pos_synced_at, created_at, updated_at
       ) VALUES (
         ?, 3, 'family', '[]',
         1, 1, 'anonymous', NULL, NULL,
         ?, NULL, NULL,
         NULL, NULL, NULL, NULL,
         NULL, NULL, ?, ?
       )`
    ).run(DEMO_USER_ID, DEMO_NICKNAME, createdAt, createdAt);
  }

  const user = getUserById(DEMO_USER_ID);
  if (!user?.pos_member_id) {
    await bindPosMember(DEMO_USER_ID, { phone: DEMO_PHONE });
  }

  return DEMO_USER_ID;
}

function resetDemoUser(userId: string): void {
  const db = getDb();
  db.prepare(`DELETE FROM care_savings_ledger WHERE user_id = ?`).run(userId);
  db.prepare(`DELETE FROM care_savings_goals WHERE user_id = ?`).run(userId);
  db.prepare(`DELETE FROM care_savings_pending WHERE user_id = ?`).run(userId);
  db.prepare(`DELETE FROM cash_reward_checkins WHERE user_id = ?`).run(userId);
  db.prepare(`DELETE FROM cash_reward_wallets WHERE user_id = ?`).run(userId);
  db.prepare(
    `DELETE FROM member_badges
     WHERE user_id = ? AND badge_type IN ('care_guardian', 'care_streak_7', 'care_redeemed', 'care_saver_month')`
  ).run(userId);
}

function sampleProductIds(): string[] {
  const rows = getDb()
    .prepare(`SELECT product_id FROM products ORDER BY price DESC LIMIT 4`)
    .all() as { product_id: string }[];
  return rows.map((row) => row.product_id);
}

function primeStreakForDay7(userId: string): void {
  const db = getDb();
  db.prepare(`DELETE FROM cash_reward_checkins WHERE user_id = ? AND checkin_date = date('now')`).run(
    userId
  );

  for (let day = 6; day >= 1; day -= 1) {
    const checkinDate = dateKeyOffset(-day);
    db.prepare(
      `INSERT OR IGNORE INTO cash_reward_checkins (
         checkin_id, user_id, checkin_date, reward_yuan, streak_day,
         jar_credited_yuan, wallet_credited_yuan, created_at
       ) VALUES (?, ?, ?, 0.5, ?, 0.35, 0.15, ?)`
    ).run(randomUUID(), userId, checkinDate, 7 - day, nowIso());
  }

  const updatedAt = nowIso();
  const wallet = db
    .prepare(`SELECT user_id FROM cash_reward_wallets WHERE user_id = ?`)
    .get(userId);
  if (wallet) {
    db.prepare(
      `UPDATE cash_reward_wallets
       SET streak_days = 6, last_checkin_date = date('now', '-1 day'), updated_at = ?
       WHERE user_id = ?`
    ).run(updatedAt, userId);
  } else {
    db.prepare(
      `INSERT INTO cash_reward_wallets (
         user_id, balance_yuan, total_earned_yuan, streak_days, last_checkin_date, created_at, updated_at
       ) VALUES (?, 0, 0, 6, date('now', '-1 day'), ?, ?)`
    ).run(userId, updatedAt, updatedAt);
  }
}

async function main(): Promise<void> {
  const uiPrep = process.argv.includes("--ui-prep");
  console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("  顾家情感闭环 · 完整 Demo 走查");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

  const config = getCareLoopConfig();
  logStep(0, "配置检查");
  logOk("care_loop enabled", config.enabled);
  logOk("ui_skin", config.ui_skin);
  logOk("show_combined_home_banner", config.show_combined_home_banner);
  logOk("jar_split_ratio", config.jar_split_ratio);

  const userId = await ensureDemoUser();
  resetDemoUser(userId);
  logOk("demo user", `${DEMO_NICKNAME} (${userId})`);

  const productIds = sampleProductIds();
  if (productIds.length === 0) {
    throw new Error("数据库无商品，请先 npm run seed");
  }

  logStep(1, "购后 · 模拟门店采购（尚无心意目标）");
  const purchase1 = await ingestPosTransaction({
    user_id: userId,
    product_ids: productIds.slice(0, 3),
    receipt_no: `DEMO-LOOP-${Date.now()}`,
  });
  const savings1 = purchase1.post_purchase.care_savings;
  logOk("purchase_id", purchase1.purchase.purchase_id);
  logOk("care_savings headline", savings1?.headline ?? "(无)");
  logOk("credited_yuan", savings1?.credited_yuan ?? 0);

  logStep(2, "购后枢纽 · loop overview（无目标时应引导设目标）");
  let loop = getCareLoopOverview(userId);
  logOk("jar.display_headline", loop.jar.display_headline);
  logOk("checkin.calendar_headline", loop.checkin.calendar_headline);
  logOk("pending_yuan", loop.jar.pending_yuan);

  logStep(3, "每日心意签到（无目标 → pending 池）");
  const checkin1 = performDailyCheckin(userId);
  logOk("care_headline", checkin1.care_headline ?? "");
  logOk("jar_credited_yuan", checkin1.jar_credited_yuan);
  logOk("wallet_credited_yuan", checkin1.wallet_credited_yuan);
  logOk("pending_yuan", getPendingYuan(userId));

  logStep(4, "设心意目标 · 给爸妈 · 补钙日常");
  const goalResult = createCareGoal({
    userId,
    templateId: TEMPLATE_ID,
    beneficiaryLabel: BENEFICIARY,
    retroactiveSource: {
      source_type: "pos_purchase",
      source_ref: purchase1.purchase.purchase_id,
    },
  });
  logOk("goal", goalResult.goal.title);
  logOk("beneficiary", goalResult.goal.beneficiary_label);
  logOk("progress_yuan", goalResult.goal.progress_yuan);
  logOk("pending_release_yuan", goalResult.pending_release_yuan ?? 0);
  logOk("progress_pct", `${goalResult.goal.progress_pct.toFixed(1)}%`);

  const badgesAfterGoal = listCareUserBadges(userId);
  const guardian = badgesAfterGoal.find((b) => b.badge_type === "care_guardian");
  logOk("badge 心意守护者", guardian ? guardian.badge_label : "(未解锁)");

  logStep(5, "每日心意签到（有目标 → 进罐）");
  getDb().prepare(`DELETE FROM cash_reward_checkins WHERE user_id = ? AND checkin_date = date('now')`).run(
    userId
  );
  getDb()
    .prepare(
      `UPDATE cash_reward_wallets
       SET streak_days = 0, last_checkin_date = NULL, updated_at = ?
       WHERE user_id = ?`
    )
    .run(nowIso(), userId);

  const checkin2 = performDailyCheckin(userId);
  loop = getCareLoopOverview(userId);
  logOk("jar_credited_yuan", checkin2.jar_credited_yuan);
  logOk("streak_day", checkin2.streak_day);
  logOk("jar progress", `¥${loop.jar.progress_yuan.toFixed(2)} (${loop.jar.progress_pct.toFixed(0)}%)`);
  logOk("calendar_headline", loop.checkin.calendar_headline);

  logStep(6, "连续 7 日签到 · 第 7 天加倍进罐 + 「坚持顾家」");
  primeStreakForDay7(userId);
  const checkin7 = performDailyCheckin(userId);
  loop = getCareLoopOverview(userId);
  logOk("streak_day", checkin7.streak_day);
  logOk("jar_credited_yuan (day7 bonus)", checkin7.jar_credited_yuan);
  logOk("care_headline", checkin7.care_headline ?? "");
  const streakBadge = listCareUserBadges(userId).find((b) => b.badge_type === "care_streak_7");
  logOk("badge 坚持顾家", streakBadge ? streakBadge.badge_label : "(未解锁)");

  logStep(7, "加速攒满 → 换购");
  const activeGoal = getCareSavingsOverview(userId).active_goal;
  if (!activeGoal) {
    throw new Error("无 active 目标");
  }
  const room = Math.max(0, activeGoal.target_yuan - activeGoal.progress_yuan);
  if (room > 0.01) {
    const topUp = creditCareJarFromActivity({
      userId,
      goalId: activeGoal.goal_id,
      source_type: "checkin_task",
      source_ref: `demo-topup-${Date.now()}`,
      saved_yuan: room,
      meta: { demo: true },
    });
    logOk("demo top-up credited", topUp.credited_yuan);
  }
  loop = getCareLoopOverview(userId);
  logOk("status", loop.jar.active_goal?.status ?? "none");
  logOk("display_headline", loop.jar.display_headline);

  const unlockedGoal = getCareSavingsOverview(userId).active_goal;
  if (unlockedGoal?.status !== "unlocked") {
    throw new Error(`目标未解锁: ${unlockedGoal?.status}`);
  }

  if (uiPrep) {
    printUiPrepInstructions(userId, unlockedGoal.beneficiary_label);
    return;
  }

  const redeem = redeemCareGoalToCart(userId, unlockedGoal.goal_id);
  logOk("redeem status", redeem.goal.status);
  logOk("store_plan products", redeem.product_ids.join(", "));
  const redeemedBadge = listCareUserBadges(userId).find((b) => b.badge_type === "care_redeemed");
  logOk("badge 礼物已送达", redeemedBadge ? redeemedBadge.badge_label : "(未解锁)");

  logStep(8, "小宁模板句");
  for (const query of ["我的心意罐", "每日心意签到", "我的顾家勋章"]) {
    const replies = generateMockAssistantReply({
      userText: query,
      userId,
      sessionId: "demo-care-loop",
    });
    const text = replies.find((r) => r.content_type === "text")?.content ?? "";
    console.log(`  · 「${query}」→ ${text.split("\n")[0].slice(0, 72)}…`);
  }

  logStep(9, "再次采购 · 闭环可重复");
  const purchase2 = await ingestPosTransaction({
    user_id: userId,
    product_ids: productIds.slice(1, 4),
    receipt_no: `DEMO-LOOP-2-${Date.now()}`,
  });
  loop = getCareLoopOverview(userId);
  logOk("post_purchase headline", purchase2.post_purchase.care_savings?.headline ?? "(无)");
  logOk("hub still enabled", loop.enabled);
  logOk("combined home banner", loop.show_combined_home_banner);

  console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("  ✅ 闭环 Demo 全部步骤通过");
  console.log("");
  console.log("  UI 走查（需 npm run dev）:");
  console.log("  · 首页合并 Banner: http://localhost:5173/");
  console.log("  · 每日心意:         http://localhost:5173/cash-checkin");
  console.log("  · 心意罐:           http://localhost:5173/care-jar");
  console.log("  · Admin 漏斗:       http://localhost:5173/admin/care-loop");
  console.log(`  · Demo user_id:     ${userId}`);
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
}

function printUiPrepInstructions(userId: string, beneficiaryLabel: string): void {
  console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("  ✅ UI 走查数据已就绪（停在换购前 · 礼物已攒满）");
  console.log("");
  console.log("  1. 确保 npm run dev 已启动");
  console.log("  2. 浏览器打开 http://localhost:5173/");
  console.log("  3. F12 → Console 粘贴并回车：");
  console.log("");
  console.log(`     localStorage.removeItem('session_token');`);
  console.log(`     localStorage.setItem('user_id', '${userId}');`);
  console.log(`     location.reload();`);
  console.log("");
  console.log(`  Demo 用户: ${DEMO_NICKNAME} (${userId})`);
  console.log(`  当前状态: 送给${beneficiaryLabel}的礼物已 100%，待换购`);
  console.log("  已解锁勋章: 心意守护者、坚持顾家");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
}

main().catch((err) => {
  console.error("\n[demo:care-loop] 失败:", err instanceof Error ? err.message : err);
  process.exit(1);
});
