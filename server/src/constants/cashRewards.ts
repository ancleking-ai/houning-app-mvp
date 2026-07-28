/** 签到领现金 · 活动规则（MVP：满额兑换超市券，非直接打款） */
export const CASH_REWARD_WITHDRAW_THRESHOLD = 20;
export const CASH_REWARD_COUPON_DISCOUNT = 5;
export const CASH_REWARD_COUPON_MIN_SPEND = 30;
export const CASH_REWARD_COUPON_TITLE = "签到红包兑换券";

export interface CashRewardTaskDef {
  task_id: string;
  title: string;
  description: string;
  /** care_loop 皮肤下的展示标题 */
  care_loop_title?: string;
  care_loop_description?: string;
  care_loop_link_path?: string;
  reward_yuan: number;
  /** 对应 analytics event_name，可选 page 前缀匹配 */
  event_name?: string;
  page_prefix?: string;
  link_path: string;
  daily_limit: number;
}

export const CASH_REWARD_TASKS: CashRewardTaskDef[] = [
  {
    task_id: "browse_home",
    title: "逛逛首页",
    care_loop_title: "看看今日特价",
    description: "打开首页浏览商品",
    reward_yuan: 0.18,
    page_prefix: "/",
    link_path: "/",
    daily_limit: 1,
  },
  {
    task_id: "view_recipe",
    title: "看一道菜谱",
    care_loop_title: "看一道适合家人的菜",
    description: "进入菜谱详情或浏览菜谱",
    reward_yuan: 0.22,
    page_prefix: "/recipes",
    link_path: "/recipes",
    daily_limit: 1,
  },
  {
    task_id: "add_cart",
    title: "加购一件商品",
    care_loop_title: "加购礼物清单里的商品",
    description: "把商品加入配送篮",
    reward_yuan: 0.25,
    event_name: "product_toggled",
    link_path: "/categories",
    care_loop_link_path: "/care-jar",
    daily_limit: 1,
  },
  {
    task_id: "visit_plaza",
    title: "逛逛跟做广场",
    care_loop_title: "看看邻居晒的家常菜",
    description: "打开广场看看邻居晒菜",
    reward_yuan: 0.15,
    page_prefix: "/plaza",
    link_path: "/plaza",
    daily_limit: 1,
  },
  {
    task_id: "complete_purchase",
    title: "完成一笔采购",
    care_loop_title: "完成本周家庭采购",
    description: "线上下单或门店结账",
    reward_yuan: 0.88,
    event_name: "purchase_completed",
    link_path: "/categories",
    daily_limit: 1,
  },
];

/** 每日签到基础奖励（按连续天数 1–7 循环加成） */
export const CHECKIN_BASE_REWARDS = [0.32, 0.38, 0.45, 0.52, 0.58, 0.66, 0.88];

/** 好友助力：每人每次助力金额、每日上限 */
export const SHARE_BOOST_YUAN = 0.12;
export const MAX_SHARE_HELPS_PER_DAY = 5;

export function encodeCashShareRef(userId: string): string {
  return Buffer.from(userId, "utf8").toString("base64url");
}

export function decodeCashShareRef(ref: string): string | null {
  try {
    const decoded = Buffer.from(ref, "base64url").toString("utf8").trim();
    return decoded || null;
  } catch {
    return null;
  }
}

export function randomInitialBalance(): number {
  const base = 12.8 + Math.random() * 5.5;
  return Math.round(base * 100) / 100;
}

export function todayDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function yesterdayDateKey(now = new Date()): string {
  const prev = new Date(now);
  prev.setDate(prev.getDate() - 1);
  return todayDateKey(prev);
}

export type CheckinCalendarDayState = "done" | "today_pending" | "today_done" | "locked";

export interface CheckinCalendarDay {
  day: number;
  state: CheckinCalendarDayState;
  label: string;
  is_big_reward: boolean;
}

/** 7 日连签面板：与 checkin_rewards 一一对应 */
export function buildCheckinCalendar(input: {
  streak_days: number;
  checked_in_today: boolean;
  last_checkin_date: string | null;
  checkin_rewards?: number[];
}): CheckinCalendarDay[] {
  const rewards = input.checkin_rewards ?? CHECKIN_BASE_REWARDS;
  const streakAlive =
    input.checked_in_today || input.last_checkin_date === yesterdayDateKey();

  let currentCycleDay = 1;
  if (streakAlive && input.streak_days > 0) {
    if (input.checked_in_today) {
      currentCycleDay = ((input.streak_days - 1) % rewards.length) + 1;
    } else {
      currentCycleDay = (input.streak_days % rewards.length) + 1;
    }
  }

  return rewards.map((_maxHint, index) => {
    const day = index + 1;
    let state: CheckinCalendarDayState = "locked";

    if (input.checked_in_today) {
      if (day < currentCycleDay) {
        state = "done";
      } else if (day === currentCycleDay) {
        state = "today_done";
      }
    } else if (!streakAlive) {
      state = day === 1 ? "today_pending" : "locked";
    } else if (day < currentCycleDay) {
      state = "done";
    } else if (day === currentCycleDay) {
      state = "today_pending";
    }

    return {
      day,
      state,
      label: day === 7 ? "第7天" : `第${day}天`,
      is_big_reward: day === 7,
    };
  });
}

export function checkinCalendarHeadline(
  calendar: CheckinCalendarDay[],
  checkedInToday: boolean
): string {
  if (checkedInToday) {
    const pendingBig = calendar.some((d) => d.day === 7 && d.state === "locked");
    if (pendingBig) {
      const daysLeft = calendar.filter((d) => d.state === "locked" && d.day <= 7).length;
      if (daysLeft > 0 && daysLeft < 7) {
        return `再签 ${daysLeft} 天领大额红包`;
      }
    }
    return "今日已签到，明天继续领";
  }
  const today = calendar.find((d) => d.state === "today_pending");
  if (today?.is_big_reward) {
    return "今天签到领大额红包！";
  }
  if (today) {
    return `连续签到第 ${today.day} 天，签到领随机红包`;
  }
  return "签到领现金，连续7天红包更大";
}

export function careLoopCheckinCalendarHeadline(input: {
  calendar: CheckinCalendarDay[];
  checked_in_today: boolean;
  streak_days: number;
}): string {
  if (input.checked_in_today) {
    if (input.streak_days > 0) {
      return `今日心意已签 · 已连续陪伴 ${input.streak_days} 天`;
    }
    return "今日心意已签，明天继续添心意";
  }
  const today = input.calendar.find((day) => day.state === "today_pending");
  if (today?.is_big_reward) {
    return "本周第 7 天，厚宁为你多添一份心意";
  }
  if (today && input.streak_days > 0) {
    return `连续陪伴 ${input.streak_days} 天 · 今日心意待签`;
  }
  if (today) {
    return "今日心意待签，签到为家人添心意";
  }
  return "每日心意签到，连续 7 天加倍进罐";
}
