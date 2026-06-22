/** T3 日历情境规则 — 与应季规则互补，偏「当下该推什么」 */

export interface CalendarContextRuleDef {
  id: string;
  label: string;
  tags: string[];
  score: number;
  /** 与 habit 标签联动时的权重提示 */
  habit_boost_keys?: string[];
}

export const CALENDAR_CONTEXT_RULES: CalendarContextRuleDef[] = [
  {
    id: "pre_spring_festival",
    label: "春节备货",
    tags: ["节日菜", "主食", "硬菜"],
    score: 1.15,
    habit_boost_keys: ["shopper_planner", "pre_holiday_buyer"],
  },
  {
    id: "pre_mid_autumn",
    label: "中秋备货",
    tags: ["硬菜", "节日菜", "家常菜"],
    score: 1,
    habit_boost_keys: ["shopper_planner", "pre_holiday_buyer"],
  },
  {
    id: "pre_national_day",
    label: "国庆备货",
    tags: ["硬菜", "家常菜", "主食"],
    score: 0.9,
    habit_boost_keys: ["shopper_planner"],
  },
  {
    id: "pre_new_year",
    label: "元旦备货",
    tags: ["节日菜", "快手菜"],
    score: 0.75,
    habit_boost_keys: ["shopper_planner"],
  },
  {
    id: "weekend_cooking",
    label: "周末好做",
    tags: ["家常菜", "炖菜", "硬菜"],
    score: 0.75,
    habit_boost_keys: ["weekend_shopper", "shopper_mixed"],
  },
  {
    id: "weekday_quick",
    label: "工作日快手",
    tags: ["快手菜", "预制菜"],
    score: 0.85,
    habit_boost_keys: ["shopper_impulse", "ready_meal_user"],
  },
];

export function monthDay(date: Date): number {
  return (date.getMonth() + 1) * 100 + date.getDate();
}

export function inMonthDayRange(date: Date, startMd: number, endMd: number): boolean {
  const md = monthDay(date);
  if (startMd <= endMd) {
    return md >= startMd && md <= endMd;
  }
  return md >= startMd || md <= endMd;
}

export function isPreHolidayPurchaseDate(date: Date): boolean {
  return (
    inMonthDayRange(date, 108, 114) ||
    inMonthDayRange(date, 901, 908) ||
    inMonthDayRange(date, 925, 930) ||
    inMonthDayRange(date, 1228, 1231)
  );
}
