import { getDb } from "../db/connection.js";
import {
  isValidFeaturedTag,
  MAX_FEATURED_TAGS,
  META_FEATURED_TAGS,
  META_FEATURED_TAGS_NOTE,
  META_FEATURED_TAGS_UPDATED_AT,
  RECOMMEND_FEATURED_TAG_OPTIONS,
} from "../constants/recommendStoreContext.js";
import {
  getActiveCalendarContextHits,
  getCalendarContextLabel,
  type CalendarContextHit,
} from "./recommendCalendarContext.js";

export type { CalendarContextHit };

export interface SeasonRuleHit {
  rule_id: string;
  label: string;
  matched_tags: string[];
  score: number;
}

export interface StoreRecommendContext {
  featured_tags: string[];
  featured_note: string | null;
  featured_updated_at: string | null;
  season_hits: SeasonRuleHit[];
  season_label: string | null;
  context_hits: CalendarContextHit[];
  context_label: string | null;
}

interface SeasonRule {
  id: string;
  label: string;
  tags: string[];
  score: number;
  activeOn(date: Date): boolean;
}

function monthDay(date: Date): number {
  return (date.getMonth() + 1) * 100 + date.getDate();
}

function inRange(date: Date, startMd: number, endMd: number): boolean {
  const md = monthDay(date);
  if (startMd <= endMd) {
    return md >= startMd && md <= endMd;
  }
  return md >= startMd || md <= endMd;
}

const SEASON_RULES: SeasonRule[] = [
  {
    id: "winter_warm",
    label: "冬季暖身",
    tags: ["炖菜", "汤类"],
    score: 1,
    activeOn(date) {
      const m = date.getMonth() + 1;
      return m >= 11 || m <= 2;
    },
  },
  {
    id: "summer_light",
    label: "夏季清爽",
    tags: ["清淡", "快手菜"],
    score: 1,
    activeOn(date) {
      const m = date.getMonth() + 1;
      return m >= 6 && m <= 8;
    },
  },
  {
    id: "spring_light",
    label: "春季清淡",
    tags: ["清淡"],
    score: 0.6,
    activeOn(date) {
      const m = date.getMonth() + 1;
      return m >= 3 && m <= 5;
    },
  },
  {
    id: "dongzhi",
    label: "冬至时节",
    tags: ["主食", "节日菜"],
    score: 1.2,
    activeOn(date) {
      return inRange(date, 1220, 1226);
    },
  },
  {
    id: "spring_festival",
    label: "春节前后",
    tags: ["节日菜", "主食"],
    score: 1,
    activeOn(date) {
      return inRange(date, 115, 215);
    },
  },
  {
    id: "mid_autumn",
    label: "中秋前后",
    tags: ["硬菜", "家常菜"],
    score: 0.8,
    activeOn(date) {
      return inRange(date, 909, 919);
    },
  },
];

let cachedFeaturedTags: string[] | null = null;
let cachedFeaturedAt: string | null = null;
let cachedFeaturedNote: string | null = null;

function nowIso(): string {
  return new Date().toISOString();
}

function readMeta(key: string): string | null {
  const row = getDb()
    .prepare(`SELECT meta_value FROM app_meta WHERE meta_key = ?`)
    .get(key) as { meta_value: string } | undefined;
  return row?.meta_value ?? null;
}

function writeMeta(key: string, value: string): void {
  getDb()
    .prepare(
      `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)
       ON CONFLICT(meta_key) DO UPDATE SET meta_value = excluded.meta_value`
    )
    .run(key, value);
}

export function invalidateStoreContextCache(): void {
  cachedFeaturedTags = null;
  cachedFeaturedAt = null;
  cachedFeaturedNote = null;
}

function parseFeaturedTagsRaw(raw: string | null): string[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter((tag): tag is string => typeof tag === "string" && isValidFeaturedTag(tag));
  } catch {
    return [];
  }
}

export function getFeaturedTags(): string[] {
  if (cachedFeaturedTags) {
    return [...cachedFeaturedTags];
  }
  cachedFeaturedTags = parseFeaturedTagsRaw(readMeta(META_FEATURED_TAGS));
  cachedFeaturedAt = readMeta(META_FEATURED_TAGS_UPDATED_AT);
  cachedFeaturedNote = readMeta(META_FEATURED_TAGS_NOTE);
  return [...cachedFeaturedTags];
}

export function getFeaturedTagsMeta(): {
  tags: string[];
  updated_at: string | null;
  note: string | null;
} {
  getFeaturedTags();
  return {
    tags: [...(cachedFeaturedTags ?? [])],
    updated_at: cachedFeaturedAt,
    note: cachedFeaturedNote,
  };
}

export function setFeaturedTags(input: {
  tags: string[];
  note?: string | null;
}): { tags: string[]; updated_at: string; note: string | null } {
  const unique = [...new Set(input.tags.filter(isValidFeaturedTag))].slice(0, MAX_FEATURED_TAGS);
  const updated_at = nowIso();
  const note = input.note?.trim() ? input.note.trim().slice(0, 80) : null;

  writeMeta(META_FEATURED_TAGS, JSON.stringify(unique));
  writeMeta(META_FEATURED_TAGS_UPDATED_AT, updated_at);
  if (note) {
    writeMeta(META_FEATURED_TAGS_NOTE, note);
  } else {
    getDb().prepare(`DELETE FROM app_meta WHERE meta_key = ?`).run(META_FEATURED_TAGS_NOTE);
  }

  cachedFeaturedTags = unique;
  cachedFeaturedAt = updated_at;
  cachedFeaturedNote = note;

  return { tags: unique, updated_at, note };
}

export function getActiveSeasonHits(date = new Date()): SeasonRuleHit[] {
  const hits: SeasonRuleHit[] = [];
  for (const rule of SEASON_RULES) {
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

export function scoreSeasonMatch(categoryTags: string, date = new Date()): number {
  let score = 0;
  for (const rule of SEASON_RULES) {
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

export function scoreFeaturedTagMatch(categoryTags: string, featuredTags?: string[]): number {
  const tags = featuredTags ?? getFeaturedTags();
  if (tags.length === 0) {
    return 0;
  }
  let score = 0;
  for (const tag of tags) {
    if (categoryTags.includes(tag)) {
      score += 1;
    }
  }
  return score;
}

export function getStoreRecommendContext(date = new Date()): StoreRecommendContext {
  const meta = getFeaturedTagsMeta();
  const season_hits = getActiveSeasonHits(date);
  const season_label =
    season_hits.length > 0 ? season_hits.map((hit) => hit.label).join(" · ") : null;

  const context_hits = getActiveCalendarContextHits(date);
  const context_label = getCalendarContextLabel(date);

  return {
    featured_tags: meta.tags,
    featured_note: meta.note,
    featured_updated_at: meta.updated_at,
    season_hits,
    season_label,
    context_hits,
    context_label,
  };
}

export function listFeaturedTagOptions(): string[] {
  return [...RECOMMEND_FEATURED_TAG_OPTIONS];
}

export { scoreContextMatch } from "./recommendCalendarContext.js";

export function validateFeaturedTagsInput(tags: unknown): string | null {
  if (!Array.isArray(tags)) {
    return "tags 必须是字符串数组";
  }
  if (tags.length > MAX_FEATURED_TAGS) {
    return `最多设置 ${MAX_FEATURED_TAGS} 个主推标签`;
  }
  for (const tag of tags) {
    if (typeof tag !== "string" || !isValidFeaturedTag(tag)) {
      return `无效标签：${String(tag)}`;
    }
  }
  return null;
}
