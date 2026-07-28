import { getDb } from "../db/connection.js";
import {
  CARE_GOAL_TEMPLATES,
  getCareGoalAudienceLabel,
  type CareGoalAudience,
  type CareGoalTemplateDef,
} from "../constants/careSavings.js";

export const META_CARE_SAVINGS_CONFIG = "care_savings_config";

export interface CareSavingsTemplateConfig {
  template_id: string;
  audience: CareGoalAudience;
  enabled: boolean;
  product_id: string;
  title: string;
  subtitle: string;
  default_beneficiary_label: string;
  compliance_note: string;
  sort_order: number;
}

export interface CareSavingsAdminTemplateRow extends CareSavingsTemplateConfig {
  audience_label: string;
  product_name: string | null;
  product_price: number | null;
  is_custom: boolean;
}

export interface CareSavingsConfig {
  delivery_subtotal_cap_ratio: number;
  pos_fallback_ratio: number;
  pos_fallback_max_yuan: number;
  pos_cap_ratio: number;
  pos_cap_max_yuan: number;
  unlock_coupon_expires_days: number;
  templates: CareSavingsTemplateConfig[];
  updated_at: string | null;
}

export interface CareSavingsAdminConfigView extends CareSavingsConfig {
  is_custom: boolean;
  template_rows: CareSavingsAdminTemplateRow[];
  stats: {
    active_goals: number;
    unlocked_goals: number;
    redeemed_goals: number;
    credits_today: number;
  };
}

let cachedConfig: CareSavingsConfig | null = null;

function nowIso(): string {
  return new Date().toISOString();
}

function roundYuan(value: number): number {
  return Math.round(value * 100) / 100;
}

function roundRatio(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function isBuiltinTemplateId(templateId: string): boolean {
  return CARE_GOAL_TEMPLATES.some((item) => item.template_id === templateId);
}

export function isCustomCareTemplateId(templateId: string): boolean {
  return templateId.startsWith("custom_");
}

function buildDefaultTemplates(): CareSavingsTemplateConfig[] {
  return CARE_GOAL_TEMPLATES.map((template, index) => ({
    template_id: template.template_id,
    audience: template.audience,
    enabled: true,
    product_id: template.product_id,
    title: template.title,
    subtitle: template.subtitle,
    default_beneficiary_label: template.default_beneficiary_label,
    compliance_note: template.compliance_note,
    sort_order: index * 10,
  }));
}

function normalizeSortOrder(value: unknown, fallback: number): number {
  const num = Number(value);
  return Number.isFinite(num) ? Math.round(num) : fallback;
}

function mergeTemplateRow(
  row: Partial<CareSavingsTemplateConfig>,
  current: CareSavingsTemplateConfig
): CareSavingsTemplateConfig {
  return {
    template_id: current.template_id,
    audience:
      row.audience === "parent" || row.audience === "child" ? row.audience : current.audience,
    enabled: row.enabled === false ? false : true,
    product_id:
      typeof row.product_id === "string" && row.product_id.trim()
        ? row.product_id.trim()
        : current.product_id,
    title:
      typeof row.title === "string" && row.title.trim() ? row.title.trim() : current.title,
    subtitle:
      typeof row.subtitle === "string" && row.subtitle.trim()
        ? row.subtitle.trim()
        : current.subtitle,
    default_beneficiary_label:
      typeof row.default_beneficiary_label === "string" && row.default_beneficiary_label.trim()
        ? row.default_beneficiary_label.trim()
        : current.default_beneficiary_label,
    compliance_note:
      typeof row.compliance_note === "string" && row.compliance_note.trim()
        ? row.compliance_note.trim()
        : current.compliance_note,
    sort_order: normalizeSortOrder(row.sort_order, current.sort_order),
  };
}

function parseCustomTemplateRow(
  row: Partial<CareSavingsTemplateConfig>,
  sortOrder: number
): CareSavingsTemplateConfig | null {
  if (typeof row.template_id !== "string" || !isCustomCareTemplateId(row.template_id)) {
    return null;
  }
  if (row.audience !== "parent" && row.audience !== "child") {
    return null;
  }
  if (typeof row.product_id !== "string" || !row.product_id.trim()) {
    return null;
  }
  if (typeof row.title !== "string" || !row.title.trim()) {
    return null;
  }
  if (typeof row.subtitle !== "string" || !row.subtitle.trim()) {
    return null;
  }
  if (
    typeof row.default_beneficiary_label !== "string" ||
    !row.default_beneficiary_label.trim()
  ) {
    return null;
  }
  if (typeof row.compliance_note !== "string" || !row.compliance_note.trim()) {
    return null;
  }
  return {
    template_id: row.template_id,
    audience: row.audience,
    enabled: row.enabled === false ? false : true,
    product_id: row.product_id.trim(),
    title: row.title.trim(),
    subtitle: row.subtitle.trim(),
    default_beneficiary_label: row.default_beneficiary_label.trim(),
    compliance_note: row.compliance_note.trim(),
    sort_order: normalizeSortOrder(row.sort_order, sortOrder),
  };
}

export function getDefaultCareSavingsConfig(): CareSavingsConfig {
  return {
    delivery_subtotal_cap_ratio: 0.15,
    pos_fallback_ratio: 0.08,
    pos_fallback_max_yuan: 20,
    pos_cap_ratio: 0.15,
    pos_cap_max_yuan: 25,
    unlock_coupon_expires_days: 14,
    templates: buildDefaultTemplates(),
    updated_at: null,
  };
}

function readMetaRaw(): string | null {
  const row = getDb()
    .prepare(`SELECT meta_value FROM app_meta WHERE meta_key = ?`)
    .get(META_CARE_SAVINGS_CONFIG) as { meta_value: string } | undefined;
  return row?.meta_value ?? null;
}

function writeMetaRaw(value: string): void {
  getDb()
    .prepare(
      `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)
       ON CONFLICT(meta_key) DO UPDATE SET meta_value = excluded.meta_value`
    )
    .run(META_CARE_SAVINGS_CONFIG, value);
}

function sortTemplateRows(rows: CareSavingsTemplateConfig[]): CareSavingsTemplateConfig[] {
  return [...rows].sort(
    (a, b) => a.sort_order - b.sort_order || a.template_id.localeCompare(b.template_id)
  );
}

function normalizeTemplates(raw: unknown, fallback: CareSavingsTemplateConfig[]): CareSavingsTemplateConfig[] {
  const byId = new Map(fallback.map((item) => [item.template_id, { ...item }]));

  if (!Array.isArray(raw)) {
    return sortTemplateRows([...byId.values()]);
  }

  const ordered: CareSavingsTemplateConfig[] = [];
  const seen = new Set<string>();

  raw.forEach((item, index) => {
    if (!item || typeof item !== "object") {
      return;
    }
    const row = item as Partial<CareSavingsTemplateConfig>;
    if (typeof row.template_id !== "string") {
      return;
    }
    const sortOrder = index * 10;

    if (isBuiltinTemplateId(row.template_id) && byId.has(row.template_id)) {
      ordered.push(
        mergeTemplateRow({ ...row, sort_order: sortOrder }, byId.get(row.template_id)!)
      );
      seen.add(row.template_id);
      return;
    }
    const custom = parseCustomTemplateRow(row, sortOrder);
    if (custom) {
      ordered.push(custom);
      seen.add(custom.template_id);
    }
  });

  for (const template of CARE_GOAL_TEMPLATES) {
    if (!seen.has(template.template_id)) {
      const base = byId.get(template.template_id)!;
      ordered.push({ ...base, sort_order: ordered.length * 10 });
    }
  }

  return sortTemplateRows(ordered);
}

function parseStoredConfig(raw: string | null): CareSavingsConfig | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<CareSavingsConfig>;
    const defaults = getDefaultCareSavingsConfig();
    return {
      delivery_subtotal_cap_ratio:
        typeof parsed.delivery_subtotal_cap_ratio === "number"
          ? parsed.delivery_subtotal_cap_ratio
          : defaults.delivery_subtotal_cap_ratio,
      pos_fallback_ratio:
        typeof parsed.pos_fallback_ratio === "number"
          ? parsed.pos_fallback_ratio
          : defaults.pos_fallback_ratio,
      pos_fallback_max_yuan:
        typeof parsed.pos_fallback_max_yuan === "number"
          ? parsed.pos_fallback_max_yuan
          : defaults.pos_fallback_max_yuan,
      pos_cap_ratio:
        typeof parsed.pos_cap_ratio === "number"
          ? parsed.pos_cap_ratio
          : defaults.pos_cap_ratio,
      pos_cap_max_yuan:
        typeof parsed.pos_cap_max_yuan === "number"
          ? parsed.pos_cap_max_yuan
          : defaults.pos_cap_max_yuan,
      unlock_coupon_expires_days:
        typeof parsed.unlock_coupon_expires_days === "number"
          ? Math.round(parsed.unlock_coupon_expires_days)
          : defaults.unlock_coupon_expires_days,
      templates: normalizeTemplates(parsed.templates, defaults.templates),
      updated_at: typeof parsed.updated_at === "string" ? parsed.updated_at : null,
    };
  } catch {
    return null;
  }
}

export function invalidateCareSavingsConfigCache(): void {
  cachedConfig = null;
}

export function getCareSavingsConfig(): CareSavingsConfig {
  if (cachedConfig) {
    return cachedConfig;
  }
  const stored = parseStoredConfig(readMetaRaw());
  const config = stored ?? getDefaultCareSavingsConfig();
  cachedConfig = {
    ...config,
    templates: sortTemplateRows(config.templates),
  };
  return cachedConfig;
}

function loadProductSummary(productId: string): { product_name: string; price: number } | null {
  const row = getDb()
    .prepare(`SELECT product_name, price FROM products WHERE product_id = ?`)
    .get(productId) as { product_name: string; price: number } | undefined;
  return row ?? null;
}

function productExists(productId: string): boolean {
  const row = getDb()
    .prepare(`SELECT product_id FROM products WHERE product_id = ?`)
    .get(productId) as { product_id: string } | undefined;
  return Boolean(row);
}

export function getResolvedCareGoalTemplate(templateId: string): CareGoalTemplateDef | undefined {
  const config = getCareSavingsConfig();
  const row = config.templates.find((item) => item.template_id === templateId);
  if (!row || !row.enabled) {
    return undefined;
  }
  return {
    template_id: row.template_id,
    audience: row.audience,
    title: row.title,
    subtitle: row.subtitle,
    product_id: row.product_id,
    default_beneficiary_label: row.default_beneficiary_label,
    compliance_note: row.compliance_note,
  };
}

export function getResolvedCareGoalTemplates(): CareGoalTemplateDef[] {
  return sortTemplateRows(getCareSavingsConfig().templates).flatMap((row) => {
    const resolved = getResolvedCareGoalTemplate(row.template_id);
    return resolved ? [resolved] : [];
  });
}

function getConfigStats() {
  const db = getDb();
  const today = new Date();
  const dateKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  const countStatus = (status: string) =>
    (
      db
        .prepare(`SELECT COUNT(*) AS count FROM care_savings_goals WHERE status = ?`)
        .get(status) as { count: number }
    ).count;

  const creditsToday = (
    db
      .prepare(
        `SELECT COUNT(*) AS count FROM care_savings_ledger
         WHERE substr(created_at, 1, 10) = ?`
      )
      .get(dateKey) as { count: number }
  ).count;

  return {
    active_goals: countStatus("active"),
    unlocked_goals: countStatus("unlocked"),
    redeemed_goals: countStatus("redeemed"),
    credits_today: creditsToday,
  };
}

function buildTemplateRows(config: CareSavingsConfig): CareSavingsAdminTemplateRow[] {
  return sortTemplateRows(config.templates).map((row) => {
    const product = loadProductSummary(row.product_id);
    return {
      ...row,
      audience_label: getCareGoalAudienceLabel(row.audience),
      product_name: product?.product_name ?? null,
      product_price: product?.price != null ? roundYuan(product.price) : null,
      is_custom: isCustomCareTemplateId(row.template_id),
    };
  });
}

export function getCareSavingsAdminConfig(): CareSavingsAdminConfigView {
  const config = getCareSavingsConfig();
  return {
    ...config,
    is_custom: Boolean(readMetaRaw()),
    template_rows: buildTemplateRows(config),
    stats: getConfigStats(),
  };
}

export function validateCareSavingsConfigPatch(
  patch: Partial<CareSavingsConfig>
): string | null {
  const current = getCareSavingsConfig();

  if (patch.delivery_subtotal_cap_ratio !== undefined) {
    const value = Number(patch.delivery_subtotal_cap_ratio);
    if (!Number.isFinite(value) || value < 0.05 || value > 0.5) {
      return "线上配送攒入上限比例须在 5%–50% 之间";
    }
  }
  if (patch.pos_fallback_ratio !== undefined) {
    const value = Number(patch.pos_fallback_ratio);
    if (!Number.isFinite(value) || value < 0 || value > 0.2) {
      return "门店兜底比例须在 0%–20% 之间";
    }
  }
  if (patch.pos_fallback_max_yuan !== undefined) {
    const value = Number(patch.pos_fallback_max_yuan);
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      return "门店兜底上限须在 0–100 元之间";
    }
  }
  if (patch.pos_cap_ratio !== undefined) {
    const value = Number(patch.pos_cap_ratio);
    if (!Number.isFinite(value) || value < 0.05 || value > 0.5) {
      return "门店攒入上限比例须在 5%–50% 之间";
    }
  }
  if (patch.pos_cap_max_yuan !== undefined) {
    const value = Number(patch.pos_cap_max_yuan);
    if (!Number.isFinite(value) || value < 1 || value > 200) {
      return "门店单笔攒入上限须在 1–200 元之间";
    }
  }
  if (patch.unlock_coupon_expires_days !== undefined) {
    const value = Number(patch.unlock_coupon_expires_days);
    if (!Number.isInteger(value) || value < 1 || value > 90) {
      return "解锁券有效期须在 1–90 天之间";
    }
  }

  if (patch.templates !== undefined) {
    if (!Array.isArray(patch.templates)) {
      return "templates 格式无效";
    }
    for (const row of patch.templates) {
      if (!row || typeof row !== "object") {
        return "templates 格式无效";
      }
      const templateId = (row as CareSavingsTemplateConfig).template_id;
      if (typeof templateId !== "string") {
        return "templates 格式无效";
      }
      if (!isBuiltinTemplateId(templateId) && !isCustomCareTemplateId(templateId)) {
        return `未知模板：${templateId}`;
      }
      if (
        (row as CareSavingsTemplateConfig).audience !== "parent" &&
        (row as CareSavingsTemplateConfig).audience !== "child"
      ) {
        return `模板 ${templateId} 的受众无效`;
      }
      const productId = (row as CareSavingsTemplateConfig).product_id;
      if (typeof productId === "string" && productId.trim() && !productExists(productId.trim())) {
        return `商品 ${productId} 不存在`;
      }
      if (
        typeof (row as CareSavingsTemplateConfig).title === "string" &&
        !(row as CareSavingsTemplateConfig).title.trim()
      ) {
        return "模板标题不能为空";
      }
      if (
        typeof (row as CareSavingsTemplateConfig).subtitle === "string" &&
        !(row as CareSavingsTemplateConfig).subtitle.trim()
      ) {
        return "模板副标题不能为空";
      }
      if (
        typeof (row as CareSavingsTemplateConfig).default_beneficiary_label === "string" &&
        !(row as CareSavingsTemplateConfig).default_beneficiary_label.trim()
      ) {
        return "默认称呼不能为空";
      }
      if (
        typeof (row as CareSavingsTemplateConfig).compliance_note === "string" &&
        !(row as CareSavingsTemplateConfig).compliance_note.trim()
      ) {
        return "合规说明不能为空";
      }
    }
  }

  const merged = {
    ...current,
    ...patch,
    templates: patch.templates ? normalizeTemplates(patch.templates, current.templates) : current.templates,
  };
  for (const row of merged.templates) {
    if (row.enabled && !productExists(row.product_id)) {
      return `模板 ${row.template_id} 关联商品 ${row.product_id} 不存在`;
    }
  }
  return null;
}

export function updateCareSavingsConfig(
  patch: Partial<CareSavingsConfig>
): CareSavingsAdminConfigView {
  const error = validateCareSavingsConfigPatch(patch);
  if (error) {
    throw new Error(error);
  }

  const current = getCareSavingsConfig();
  const next: CareSavingsConfig = {
    delivery_subtotal_cap_ratio:
      patch.delivery_subtotal_cap_ratio !== undefined
        ? roundRatio(Number(patch.delivery_subtotal_cap_ratio))
        : current.delivery_subtotal_cap_ratio,
    pos_fallback_ratio:
      patch.pos_fallback_ratio !== undefined
        ? roundRatio(Number(patch.pos_fallback_ratio))
        : current.pos_fallback_ratio,
    pos_fallback_max_yuan:
      patch.pos_fallback_max_yuan !== undefined
        ? roundYuan(Number(patch.pos_fallback_max_yuan))
        : current.pos_fallback_max_yuan,
    pos_cap_ratio:
      patch.pos_cap_ratio !== undefined
        ? roundRatio(Number(patch.pos_cap_ratio))
        : current.pos_cap_ratio,
    pos_cap_max_yuan:
      patch.pos_cap_max_yuan !== undefined
        ? roundYuan(Number(patch.pos_cap_max_yuan))
        : current.pos_cap_max_yuan,
    unlock_coupon_expires_days:
      patch.unlock_coupon_expires_days !== undefined
        ? Math.round(Number(patch.unlock_coupon_expires_days))
        : current.unlock_coupon_expires_days,
    templates:
      patch.templates !== undefined
        ? normalizeTemplates(patch.templates, current.templates)
        : current.templates.map((item) => ({ ...item })),
    updated_at: nowIso(),
  };

  writeMetaRaw(JSON.stringify(next));
  cachedConfig = next;
  return getCareSavingsAdminConfig();
}

export function resetCareSavingsConfig(): CareSavingsAdminConfigView {
  getDb().prepare(`DELETE FROM app_meta WHERE meta_key = ?`).run(META_CARE_SAVINGS_CONFIG);
  cachedConfig = null;
  return getCareSavingsAdminConfig();
}
