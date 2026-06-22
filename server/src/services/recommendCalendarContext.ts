import {
  CALENDAR_CONTEXT_RULES,
  inMonthDayRange,
  type CalendarContextRuleDef,
} from "../constants/recommendCalendarContext.js";

export interface CalendarContextHit {
  rule_id: string;
  label: string;
  matched_tags: string[];
  score: number;
}

type ActiveCalendarRule = CalendarContextRuleDef & {
  activeOn(date: Date): boolean;
};

const ACTIVE_RULES: ActiveCalendarRule[] = CALENDAR_CONTEXT_RULES.map((rule) => {
  switch (rule.id) {
    case "pre_spring_festival":
      return { ...rule, activeOn: (date) => inMonthDayRange(date, 108, 114) };
    case "pre_mid_autumn":
      return { ...rule, activeOn: (date) => inMonthDayRange(date, 901, 908) };
    case "pre_national_day":
      return { ...rule, activeOn: (date) => inMonthDayRange(date, 925, 930) };
    case "pre_new_year":
      return { ...rule, activeOn: (date) => inMonthDayRange(date, 1228, 1231) };
    case "weekend_cooking":
      return {
        ...rule,
        activeOn: (date) => {
          const day = date.getDay();
          return day === 0 || day === 6;
        },
      };
    case "weekday_quick":
      return {
        ...rule,
        activeOn: (date) => {
          const day = date.getDay();
          return day >= 1 && day <= 5;
        },
      };
    default:
      return { ...rule, activeOn: () => false };
  }
});

export function getActiveCalendarContextHits(date = new Date()): CalendarContextHit[] {
  const hits: CalendarContextHit[] = [];
  for (const rule of ACTIVE_RULES) {
    if (!rule.activeOn(date)) {
      continue;
    }
    hits.push({
      rule_id: rule.id,
      label: rule.label,
      matched_tags: rule.tags,
      score: rule.score,
    });
  }
  return hits;
}

export function scoreContextMatch(categoryTags: string, date = new Date()): number {
  let score = 0;
  for (const rule of ACTIVE_RULES) {
    if (!rule.activeOn(date)) {
      continue;
    }
    for (const tag of rule.tags) {
      if (categoryTags.includes(tag)) {
        score = Math.max(score, rule.score);
        break;
      }
    }
  }
  return score;
}

export function getCalendarContextLabel(date = new Date()): string | null {
  const hits = getActiveCalendarContextHits(date);
  if (hits.length === 0) {
    return null;
  }
  return hits.map((hit) => hit.label).join(" · ");
}

export function getHabitKeysBoostedByCalendar(date = new Date()): Set<string> {
  const keys = new Set<string>();
  for (const rule of ACTIVE_RULES) {
    if (!rule.activeOn(date)) {
      continue;
    }
    for (const key of rule.habit_boost_keys ?? []) {
      keys.add(key);
    }
  }
  return keys;
}

export function hasPreHolidayContext(date = new Date()): boolean {
  return getActiveCalendarContextHits(date).some((hit) => hit.rule_id.startsWith("pre_"));
}
