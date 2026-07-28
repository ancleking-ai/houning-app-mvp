import type { ClosingNoteTheme } from "./closingNoteThemes.js";

export interface ClosingNoteThemeDef {
  theme_id: ClosingNoteTheme;
  label: string;
  trigger_hint: string;
  placeholders: string[];
  sort_order: number;
}

export const CLOSING_NOTE_THEME_DEFS: ClosingNoteThemeDef[] = [
  {
    theme_id: "child_snack_care",
    label: "给孩子 · 零食关怀",
    trigger_hint: "家庭档案有孩子，且订单含零食类商品",
    placeholders: ["{child_label}", "{snack_preview}", "{snack_more}", "{finish_days}"],
    sort_order: 0,
  },
  {
    theme_id: "parent_nutrition",
    label: "给长辈 · 营养关怀",
    trigger_hint: "家庭档案有长辈，且订单含营养类商品（P061/P062 或营养分类）",
    placeholders: ["{parent_label}", "{item_name}", "{item_more}"],
    sort_order: 10,
  },
  {
    theme_id: "weekly_stock",
    label: "一周备货",
    trigger_hint: "订单商品 ≥ 8 件",
    placeholders: ["{total_items}"],
    sort_order: 20,
  },
  {
    theme_id: "balanced_home_cook",
    label: "家常均衡",
    trigger_hint: "蔬菜 ≥ 2 且肉/蛋/鱼 ≥ 1",
    placeholders: [],
    sort_order: 30,
  },
  {
    theme_id: "home_cook_default",
    label: "默认 · 掌勺人",
    trigger_hint: "以上均不匹配时的兜底",
    placeholders: [],
    sort_order: 40,
  },
];

export const CLOSING_NOTE_THEME_IDS = CLOSING_NOTE_THEME_DEFS.map((item) => item.theme_id);

export function getClosingNoteThemeLabel(themeId: ClosingNoteTheme): string {
  return CLOSING_NOTE_THEME_DEFS.find((item) => item.theme_id === themeId)?.label ?? themeId;
}
