import { getDb } from "../db/connection.js";
import { CLOSING_NOTE_BRAND, type ClosingNoteTheme } from "../constants/closingNoteThemes.js";
import {
  CLOSING_NOTE_THEME_DEFS,
  CLOSING_NOTE_THEME_IDS,
  getClosingNoteThemeLabel,
  type ClosingNoteThemeDef,
} from "../constants/closingNoteThemeDefs.js";
import { isLlmConfigured, getLlmProviderLabel } from "./llmChat.js";

export const META_CLOSING_NOTE_CONFIG = "closing_note_config";

export interface ClosingNoteTemplateConfig {
  theme_id: ClosingNoteTheme;
  enabled: boolean;
  praise: string;
  insight: string;
  tip: string | null;
  closing: string;
  sort_order: number;
}

export interface ClosingNoteTemplateRow extends ClosingNoteTemplateConfig {
  label: string;
  trigger_hint: string;
  placeholders: string[];
}

export interface ClosingNoteConfig {
  llm_polish_enabled: boolean;
  templates: ClosingNoteTemplateConfig[];
  updated_at: string | null;
}

export interface ClosingNoteAdminConfigView extends ClosingNoteConfig {
  is_custom: boolean;
  llm_api_configured: boolean;
  llm_provider_label: string | null;
  template_rows: ClosingNoteTemplateRow[];
  stats: {
    notes_today: number;
  };
}

let cachedConfig: ClosingNoteConfig | null = null;

function nowIso(): string {
  return new Date().toISOString();
}

function themeDef(themeId: ClosingNoteTheme): ClosingNoteThemeDef {
  return CLOSING_NOTE_THEME_DEFS.find((item) => item.theme_id === themeId)!;
}

function buildDefaultTemplates(): ClosingNoteTemplateConfig[] {
  return [
    {
      theme_id: "child_snack_care",
      enabled: true,
      praise: "又把一家的餐桌安排妥了，辛苦啦。",
      insight:
        "这次还给{child_label}备了{snack_preview}{snack_more}，想得真周到。",
      tip: "小建议：可以先让{child_label}吃点蔬菜、蛋白质垫垫肚子，再享这些零食；开封的几样 {finish_days} 天内分完，更新鲜也更安心。",
      closing: `——${CLOSING_NOTE_BRAND}，愿您每一餐都省心、暖心。`,
      sort_order: 0,
    },
    {
      theme_id: "parent_nutrition",
      enabled: true,
      praise: "家里的一日三餐，就靠您这样默默张罗。",
      insight: "这次还给{parent_label}选了{item_name}{item_more}，这份惦记很暖。",
      tip: "记得提醒他们按说明适量食用，日常饮食均衡最好。",
      closing: `——${CLOSING_NOTE_BRAND}，谢谢您把家人的健康放在心上。`,
      sort_order: 10,
    },
    {
      theme_id: "weekly_stock",
      enabled: true,
      praise: "一口气把一家人的口粮都备齐了，真是家里的顶梁柱。",
      insight: "这次选了 {total_items} 样商品，柴米油盐都安排得明明白白。",
      tip: "粮油干货记得阴凉干燥存放，叶菜和冷鲜优先吃，不浪费您的辛苦。",
      closing: `——${CLOSING_NOTE_BRAND}，下次还来，我们继续帮您搭配。`,
      sort_order: 20,
    },
    {
      theme_id: "balanced_home_cook",
      enabled: true,
      praise: "新鲜菜、肉蛋都选齐了，一家人的一口热饭，就靠您这样上心。",
      insight: "荤素搭配得很均衡，掌勺的人最懂家人的胃。",
      tip: "厚宁已为您匹配拿手菜，照着做省心又好吃。",
      closing: `——${CLOSING_NOTE_BRAND}，谢谢把餐桌交给我们。`,
      sort_order: 30,
    },
    {
      theme_id: "home_cook_default",
      enabled: true,
      praise: "又把一家的餐桌安排妥了，辛苦啦。",
      insight: "柴米油盐里藏着的，都是您对家人的爱。",
      tip: null,
      closing: `——${CLOSING_NOTE_BRAND}，愿您每一次采购都顺心、满意。`,
      sort_order: 40,
    },
  ];
}

function readMetaRaw(): string | null {
  const row = getDb()
    .prepare(`SELECT meta_value FROM app_meta WHERE meta_key = ?`)
    .get(META_CLOSING_NOTE_CONFIG) as { meta_value: string } | undefined;
  return row?.meta_value ?? null;
}

function writeMetaRaw(value: string): void {
  getDb()
    .prepare(
      `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)
       ON CONFLICT(meta_key) DO UPDATE SET meta_value = excluded.meta_value`
    )
    .run(META_CLOSING_NOTE_CONFIG, value);
}

function normalizeSortOrder(value: unknown, fallback: number): number {
  const num = Number(value);
  return Number.isFinite(num) ? Math.round(num) : fallback;
}

function mergeTemplateRow(
  row: Partial<ClosingNoteTemplateConfig>,
  current: ClosingNoteTemplateConfig
): ClosingNoteTemplateConfig {
  return {
    theme_id: current.theme_id,
    enabled: row.enabled === false ? false : true,
    praise:
      typeof row.praise === "string" && row.praise.trim() ? row.praise.trim() : current.praise,
    insight:
      typeof row.insight === "string" && row.insight.trim()
        ? row.insight.trim()
        : current.insight,
    tip:
      row.tip === null
        ? null
        : typeof row.tip === "string" && row.tip.trim()
          ? row.tip.trim()
          : current.tip,
    closing:
      typeof row.closing === "string" && row.closing.trim()
        ? row.closing.trim()
        : current.closing,
    sort_order: normalizeSortOrder(row.sort_order, current.sort_order),
  };
}

function sortTemplates(rows: ClosingNoteTemplateConfig[]): ClosingNoteTemplateConfig[] {
  return [...rows].sort(
    (a, b) => a.sort_order - b.sort_order || a.theme_id.localeCompare(b.theme_id)
  );
}

function normalizeTemplates(
  raw: unknown,
  fallback: ClosingNoteTemplateConfig[]
): ClosingNoteTemplateConfig[] {
  const byId = new Map(fallback.map((item) => [item.theme_id, { ...item }]));
  if (!Array.isArray(raw)) {
    return sortTemplates([...byId.values()]);
  }

  const ordered: ClosingNoteTemplateConfig[] = [];
  const seen = new Set<string>();

  raw.forEach((item, index) => {
    if (!item || typeof item !== "object") {
      return;
    }
    const row = item as Partial<ClosingNoteTemplateConfig>;
    if (typeof row.theme_id !== "string" || !CLOSING_NOTE_THEME_IDS.includes(row.theme_id)) {
      return;
    }
    const current = byId.get(row.theme_id)!;
    ordered.push(mergeTemplateRow({ ...row, sort_order: index * 10 }, current));
    seen.add(row.theme_id);
  });

  for (const themeId of CLOSING_NOTE_THEME_IDS) {
    if (!seen.has(themeId)) {
      ordered.push({ ...byId.get(themeId)!, sort_order: ordered.length * 10 });
    }
  }

  return sortTemplates(ordered);
}

function parseStoredConfig(raw: string | null): ClosingNoteConfig | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<ClosingNoteConfig>;
    const defaults = getDefaultClosingNoteConfig();
    return {
      llm_polish_enabled:
        typeof parsed.llm_polish_enabled === "boolean"
          ? parsed.llm_polish_enabled
          : defaults.llm_polish_enabled,
      templates: normalizeTemplates(parsed.templates, defaults.templates),
      updated_at: typeof parsed.updated_at === "string" ? parsed.updated_at : null,
    };
  } catch {
    return null;
  }
}

export function getDefaultClosingNoteConfig(): ClosingNoteConfig {
  return {
    llm_polish_enabled: false,
    templates: buildDefaultTemplates(),
    updated_at: null,
  };
}

export function invalidateClosingNoteConfigCache(): void {
  cachedConfig = null;
}

export function getClosingNoteConfig(): ClosingNoteConfig {
  if (cachedConfig) {
    return cachedConfig;
  }
  const stored = parseStoredConfig(readMetaRaw());
  const config = stored ?? getDefaultClosingNoteConfig();
  cachedConfig = {
    ...config,
    templates: sortTemplates(config.templates),
  };
  return cachedConfig;
}

export function getResolvedClosingNoteTemplate(
  themeId: ClosingNoteTheme
): ClosingNoteTemplateConfig | undefined {
  const row = getClosingNoteConfig().templates.find((item) => item.theme_id === themeId);
  if (!row || !row.enabled) {
    return undefined;
  }
  return row;
}

function buildTemplateRows(config: ClosingNoteConfig): ClosingNoteTemplateRow[] {
  return sortTemplates(config.templates).map((row) => {
    const def = themeDef(row.theme_id);
    return {
      ...row,
      label: def.label,
      trigger_hint: def.trigger_hint,
      placeholders: def.placeholders,
    };
  });
}

function getConfigStats() {
  const today = new Date();
  const dateKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const notesToday = (
    getDb()
      .prepare(
        `SELECT COUNT(*) AS count FROM notifications
         WHERE event_type = 'houning_closing_note'
           AND substr(created_at, 1, 10) = ?`
      )
      .get(dateKey) as { count: number }
  ).count;
  return { notes_today: notesToday };
}

export function getClosingNoteAdminConfig(): ClosingNoteAdminConfigView {
  const config = getClosingNoteConfig();
  return {
    ...config,
    is_custom: Boolean(readMetaRaw()),
    llm_api_configured: isLlmConfigured(),
    llm_provider_label: getLlmProviderLabel(),
    template_rows: buildTemplateRows(config),
    stats: getConfigStats(),
  };
}

function closingContainsBrand(text: string): boolean {
  return text.includes(CLOSING_NOTE_BRAND) || text.includes("厚宁");
}

export function validateClosingNoteConfigPatch(
  patch: Partial<ClosingNoteConfig>
): string | null {
  if (patch.templates !== undefined) {
    if (!Array.isArray(patch.templates)) {
      return "templates 格式无效";
    }
    for (const row of patch.templates) {
      if (!row || typeof row !== "object") {
        return "templates 格式无效";
      }
      const themeId = (row as ClosingNoteTemplateConfig).theme_id;
      if (typeof themeId !== "string" || !CLOSING_NOTE_THEME_IDS.includes(themeId)) {
        return `未知主题：${String(themeId)}`;
      }
      if (typeof (row as ClosingNoteTemplateConfig).praise === "string") {
        if (!(row as ClosingNoteTemplateConfig).praise.trim()) {
          return `${getClosingNoteThemeLabel(themeId)} · 赞颂不能为空`;
        }
      }
      if (typeof (row as ClosingNoteTemplateConfig).insight === "string") {
        if (!(row as ClosingNoteTemplateConfig).insight.trim()) {
          return `${getClosingNoteThemeLabel(themeId)} · 洞察不能为空`;
        }
      }
      if (typeof (row as ClosingNoteTemplateConfig).closing === "string") {
        const closing = (row as ClosingNoteTemplateConfig).closing.trim();
        if (!closing) {
          return `${getClosingNoteThemeLabel(themeId)} · 厚宁收口不能为空`;
        }
        if (!closingContainsBrand(closing)) {
          return `${getClosingNoteThemeLabel(themeId)} · 收口须含「厚宁」或「${CLOSING_NOTE_BRAND}」`;
        }
      }
    }
  }
  return null;
}

export function updateClosingNoteConfig(
  patch: Partial<ClosingNoteConfig>
): ClosingNoteAdminConfigView {
  const error = validateClosingNoteConfigPatch(patch);
  if (error) {
    throw new Error(error);
  }

  const current = getClosingNoteConfig();
  const next: ClosingNoteConfig = {
    llm_polish_enabled:
      patch.llm_polish_enabled !== undefined
        ? patch.llm_polish_enabled === true
        : current.llm_polish_enabled,
    templates:
      patch.templates !== undefined
        ? normalizeTemplates(patch.templates, current.templates)
        : current.templates.map((item) => ({ ...item })),
    updated_at: nowIso(),
  };

  writeMetaRaw(JSON.stringify(next));
  cachedConfig = next;
  return getClosingNoteAdminConfig();
}

export function resetClosingNoteConfig(): ClosingNoteAdminConfigView {
  getDb().prepare(`DELETE FROM app_meta WHERE meta_key = ?`).run(META_CLOSING_NOTE_CONFIG);
  cachedConfig = null;
  return getClosingNoteAdminConfig();
}
