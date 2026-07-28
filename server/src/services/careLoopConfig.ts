import { getDb } from "../db/connection.js";

export const META_CARE_LOOP_CONFIG = "care_loop_config";

export interface CareLoopCopyConfig {
  checkin_page_title: string;
  wallet_action_label: string;
  hub_title: string;
  hub_checkin_cta: string;
  hub_jar_cta: string;
  hub_goal_cta: string;
}

export interface CareLoopConfig {
  enabled: boolean;
  ui_skin: "care_loop" | "classic_cash";
  jar_split_ratio: number;
  streak_day7_multiplier: number;
  show_combined_home_banner: boolean;
  copy: CareLoopCopyConfig;
  updated_at: string | null;
}

let cachedConfig: CareLoopConfig | null = null;

function nowIso(): string {
  return new Date().toISOString();
}

export function getDefaultCareLoopConfig(): CareLoopConfig {
  return {
    enabled: true,
    ui_skin: "care_loop",
    jar_split_ratio: 0.7,
    streak_day7_multiplier: 1.5,
    show_combined_home_banner: true,
    copy: {
      checkin_page_title: "每日心意",
      wallet_action_label: "兑换心意券",
      hub_title: "为家人攒心意",
      hub_checkin_cta: "每日心意",
      hub_jar_cta: "心意罐",
      hub_goal_cta: "设心意目标",
    },
    updated_at: null,
  };
}

function readMetaRaw(): string | null {
  const row = getDb()
    .prepare(`SELECT meta_value FROM app_meta WHERE meta_key = ?`)
    .get(META_CARE_LOOP_CONFIG) as { meta_value: string } | undefined;
  return row?.meta_value ?? null;
}

function writeMetaRaw(value: string): void {
  getDb()
    .prepare(
      `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)
       ON CONFLICT(meta_key) DO UPDATE SET meta_value = excluded.meta_value`
    )
    .run(META_CARE_LOOP_CONFIG, value);
}

function parseStoredConfig(raw: string | null): CareLoopConfig | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<CareLoopConfig>;
    const defaults = getDefaultCareLoopConfig();
    const copyRaw = parsed.copy;
    const copyPartial =
      copyRaw && typeof copyRaw === "object"
        ? (copyRaw as Partial<CareLoopCopyConfig>)
        : {};
    return {
      enabled: parsed.enabled ?? defaults.enabled,
      ui_skin:
        parsed.ui_skin === "classic_cash" ? "classic_cash" : "care_loop",
      jar_split_ratio:
        typeof parsed.jar_split_ratio === "number" &&
        parsed.jar_split_ratio >= 0 &&
        parsed.jar_split_ratio <= 1
          ? parsed.jar_split_ratio
          : defaults.jar_split_ratio,
      streak_day7_multiplier:
        typeof parsed.streak_day7_multiplier === "number" &&
        parsed.streak_day7_multiplier >= 1
          ? parsed.streak_day7_multiplier
          : defaults.streak_day7_multiplier,
      show_combined_home_banner:
        parsed.show_combined_home_banner ?? defaults.show_combined_home_banner,
      copy: {
        checkin_page_title:
          typeof copyPartial.checkin_page_title === "string"
            ? copyPartial.checkin_page_title
            : defaults.copy.checkin_page_title,
        wallet_action_label:
          typeof copyPartial.wallet_action_label === "string"
            ? copyPartial.wallet_action_label
            : defaults.copy.wallet_action_label,
        hub_title:
          typeof copyPartial.hub_title === "string"
            ? copyPartial.hub_title
            : defaults.copy.hub_title,
        hub_checkin_cta:
          typeof copyPartial.hub_checkin_cta === "string"
            ? copyPartial.hub_checkin_cta
            : defaults.copy.hub_checkin_cta,
        hub_jar_cta:
          typeof copyPartial.hub_jar_cta === "string"
            ? copyPartial.hub_jar_cta
            : defaults.copy.hub_jar_cta,
        hub_goal_cta:
          typeof copyPartial.hub_goal_cta === "string"
            ? copyPartial.hub_goal_cta
            : defaults.copy.hub_goal_cta,
      },
      updated_at: typeof parsed.updated_at === "string" ? parsed.updated_at : null,
    };
  } catch {
    return null;
  }
}

export function invalidateCareLoopConfigCache(): void {
  cachedConfig = null;
}

export function getCareLoopConfig(): CareLoopConfig {
  if (cachedConfig) {
    return cachedConfig;
  }
  const stored = parseStoredConfig(readMetaRaw());
  cachedConfig = stored ?? getDefaultCareLoopConfig();
  return cachedConfig;
}

export interface CareLoopAdminConfigView extends CareLoopConfig {
  is_custom: boolean;
}

export function getCareLoopAdminConfig(): CareLoopAdminConfigView {
  const config = getCareLoopConfig();
  return {
    ...config,
    is_custom: readMetaRaw() !== null,
  };
}

export function validateCareLoopConfigPatch(
  patch: Partial<Omit<CareLoopConfig, "copy">> & { copy?: Partial<CareLoopCopyConfig> }
): string | null {
  if (patch.jar_split_ratio !== undefined) {
    const ratio = Number(patch.jar_split_ratio);
    if (!Number.isFinite(ratio) || ratio < 0 || ratio > 1) {
      return "jar_split_ratio 须在 0–1 之间";
    }
  }
  if (patch.streak_day7_multiplier !== undefined) {
    const mult = Number(patch.streak_day7_multiplier);
    if (!Number.isFinite(mult) || mult < 1) {
      return "streak_day7_multiplier 须 ≥ 1";
    }
  }
  if (patch.ui_skin !== undefined && patch.ui_skin !== "care_loop" && patch.ui_skin !== "classic_cash") {
    return "ui_skin 无效";
  }
  if (patch.copy) {
    for (const [key, value] of Object.entries(patch.copy)) {
      if (typeof value === "string" && !value.trim()) {
        return `copy.${key} 不能为空`;
      }
    }
  }
  return null;
}

export function updateCareLoopConfig(
  patch: Partial<Omit<CareLoopConfig, "copy">> & { copy?: Partial<CareLoopCopyConfig> }
): CareLoopAdminConfigView {
  const error = validateCareLoopConfigPatch(patch);
  if (error) {
    throw new Error(error);
  }

  const current = getCareLoopConfig();
  const next: CareLoopConfig = {
    ...current,
    enabled: patch.enabled ?? current.enabled,
    ui_skin: patch.ui_skin ?? current.ui_skin,
    jar_split_ratio: patch.jar_split_ratio ?? current.jar_split_ratio,
    streak_day7_multiplier: patch.streak_day7_multiplier ?? current.streak_day7_multiplier,
    show_combined_home_banner:
      patch.show_combined_home_banner ?? current.show_combined_home_banner,
    copy: {
      ...current.copy,
      ...(patch.copy ?? {}),
    },
    updated_at: nowIso(),
  };

  if (next.ui_skin === "classic_cash") {
    next.jar_split_ratio = 0;
  }

  writeMetaRaw(JSON.stringify(next));
  invalidateCareLoopConfigCache();
  cachedConfig = next;
  return getCareLoopAdminConfig();
}

export function resetCareLoopConfig(): CareLoopAdminConfigView {
  getDb().prepare(`DELETE FROM app_meta WHERE meta_key = ?`).run(META_CARE_LOOP_CONFIG);
  invalidateCareLoopConfigCache();
  cachedConfig = null;
  return getCareLoopAdminConfig();
}
