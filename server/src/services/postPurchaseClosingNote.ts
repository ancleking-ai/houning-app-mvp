import { getDb } from "../db/connection.js";
import {
  CLOSING_NOTE_BRAND,
  MEAT_CATEGORIES,
  PARENT_NUTRITION_PRODUCT_IDS,
  SNACK_CATEGORY_KEYWORDS,
  SNACK_NAME_KEYWORDS,
  STAPLE_CATEGORIES,
  VEGGIE_CATEGORY,
  type ClosingNoteTheme,
} from "../constants/closingNoteThemes.js";
import { getResolvedClosingNoteTemplate } from "./closingNoteConfig.js";
import { polishHouningClosingNote } from "./closingNoteLlmPolish.js";
import { listFamilyMembers } from "./familyMembers.js";
import { createNotification } from "./notifications.js";

export interface HouningClosingNote {
  theme: ClosingNoteTheme;
  praise: string;
  insight: string;
  tip: string | null;
  closing: string;
  full_text: string;
}

interface ProductRow {
  product_id: string;
  product_name: string;
  category: string | null;
}

interface PurchaseInsight {
  hasChild: boolean;
  hasParent: boolean;
  childLabel: string;
  parentLabel: string;
  snackItems: ProductRow[];
  veggieCount: number;
  meatCount: number;
  stapleCount: number;
  parentNutritionItems: ProductRow[];
  totalItems: number;
}

export const CLOSING_NOTE_PREVIEW_VARS: Record<string, string> = {
  child_label: "小宝",
  parent_label: "爸妈",
  snack_preview: "儿童肠、小圆子",
  snack_more: "等",
  finish_days: "3",
  item_name: "老年高钙奶",
  item_more: "",
  total_items: "12",
};

function isSnackProduct(row: ProductRow): boolean {
  const category = row.category ?? "";
  const name = row.product_name;
  if (SNACK_CATEGORY_KEYWORDS.some((keyword) => category.includes(keyword))) {
    return true;
  }
  if (category.includes("预制菜") && (name.includes("肠") || name.includes("丸"))) {
    return true;
  }
  if (name === "白糖" || name.includes("食盐")) {
    return false;
  }
  return SNACK_NAME_KEYWORDS.some((keyword) => name.includes(keyword));
}

function loadProducts(productIds: string[]): ProductRow[] {
  const unique = [...new Set(productIds.filter(Boolean))];
  if (unique.length === 0) {
    return [];
  }
  const placeholders = unique.map(() => "?").join(", ");
  const rows = getDb()
    .prepare(
      `SELECT product_id, product_name, category FROM products WHERE product_id IN (${placeholders})`
    )
    .all(...unique) as ProductRow[];
  const byId = new Map(rows.map((row) => [row.product_id, row]));
  return unique.flatMap((id) => {
    const row = byId.get(id);
    return row ? [row] : [];
  });
}

function pickChildLabel(userId: string): string {
  const members = listFamilyMembers(userId);
  const child = members.find(
    (member) =>
      member.relation === "child" ||
      member.age_group === "0-6" ||
      member.age_group === "7-12" ||
      member.age_group === "13-17"
  );
  return child?.nickname?.trim() || "孩子";
}

function pickParentLabel(userId: string): string {
  const members = listFamilyMembers(userId);
  const parent = members.find(
    (member) => member.relation === "parent" || member.age_group === "60+"
  );
  return parent?.nickname?.trim() || "爸妈";
}

function analyzePurchase(userId: string, productIds: string[]): PurchaseInsight {
  const products = loadProducts(productIds);
  const members = listFamilyMembers(userId);
  const hasChild = members.some(
    (member) =>
      member.relation === "child" ||
      member.age_group === "0-6" ||
      member.age_group === "7-12" ||
      member.age_group === "13-17"
  );
  const hasParent = members.some(
    (member) => member.relation === "parent" || member.age_group === "60+"
  );

  return {
    hasChild,
    hasParent,
    childLabel: pickChildLabel(userId),
    parentLabel: pickParentLabel(userId),
    snackItems: products.filter(isSnackProduct),
    veggieCount: products.filter((row) => row.category === VEGGIE_CATEGORY).length,
    meatCount: products.filter((row) => row.category && MEAT_CATEGORIES.has(row.category))
      .length,
    stapleCount: products.filter((row) => row.category && STAPLE_CATEGORIES.has(row.category))
      .length,
    parentNutritionItems: products.filter(
      (row) =>
        PARENT_NUTRITION_PRODUCT_IDS.has(row.product_id) ||
        (row.category ?? "").includes("营养")
    ),
    totalItems: products.length,
  };
}

function joinNote(parts: string[]): string {
  return parts.filter(Boolean).join("");
}

function snackFinishDays(count: number): number {
  if (count >= 3) {
    return 5;
  }
  if (count >= 2) {
    return 3;
  }
  return 2;
}

export function substituteClosingNotePlaceholders(
  template: string,
  vars: Record<string, string>
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? `{${key}}`);
}

function buildPlaceholderVars(
  theme: ClosingNoteTheme,
  insight: PurchaseInsight
): Record<string, string> {
  const snackPreview = insight.snackItems
    .slice(0, 2)
    .map((item) => item.product_name)
    .join("、");
  const itemName = insight.parentNutritionItems[0]?.product_name ?? "营养好礼";

  return {
    child_label: insight.childLabel,
    parent_label: insight.parentLabel,
    snack_preview: snackPreview,
    snack_more: insight.snackItems.length > 2 ? "等" : "",
    finish_days: String(snackFinishDays(insight.snackItems.length)),
    item_name: itemName,
    item_more: insight.parentNutritionItems.length > 1 ? "等" : "",
    total_items: String(insight.totalItems),
    brand: CLOSING_NOTE_BRAND,
  };
}

function resolveTip(
  theme: ClosingNoteTheme,
  insight: PurchaseInsight,
  tipTemplate: string | null,
  vars: Record<string, string>
): string | null {
  if (!tipTemplate?.trim()) {
    return null;
  }
  if (theme === "weekly_stock" && insight.stapleCount === 0) {
    return null;
  }
  return substituteClosingNotePlaceholders(tipTemplate, vars);
}

function renderClosingNote(
  theme: ClosingNoteTheme,
  insight: PurchaseInsight
): HouningClosingNote | null {
  const template = getResolvedClosingNoteTemplate(theme);
  if (!template) {
    return null;
  }

  const vars = buildPlaceholderVars(theme, insight);
  const praise = substituteClosingNotePlaceholders(template.praise, vars);
  const insightText = substituteClosingNotePlaceholders(template.insight, vars);
  const tip = resolveTip(theme, insight, template.tip, vars);
  const closing = substituteClosingNotePlaceholders(template.closing, vars);

  return {
    theme,
    praise,
    insight: insightText,
    tip,
    closing,
    full_text: joinNote([praise, insightText, tip ?? "", closing]),
  };
}

function pickTheme(insight: PurchaseInsight): ClosingNoteTheme {
  if (insight.hasChild && insight.snackItems.length > 0) {
    if (getResolvedClosingNoteTemplate("child_snack_care")) {
      return "child_snack_care";
    }
  }
  if (insight.hasParent && insight.parentNutritionItems.length > 0) {
    if (getResolvedClosingNoteTemplate("parent_nutrition")) {
      return "parent_nutrition";
    }
  }
  if (insight.totalItems >= 8) {
    if (getResolvedClosingNoteTemplate("weekly_stock")) {
      return "weekly_stock";
    }
  }
  if (insight.veggieCount >= 2 && insight.meatCount >= 1) {
    if (getResolvedClosingNoteTemplate("balanced_home_cook")) {
      return "balanced_home_cook";
    }
  }
  return "home_cook_default";
}

export function buildHouningClosingNote(
  userId: string,
  productIds: string[]
): HouningClosingNote {
  const insight = analyzePurchase(userId, productIds);
  const theme = pickTheme(insight);
  const note = renderClosingNote(theme, insight);
  if (note) {
    return note;
  }

  const fallback = renderClosingNote("home_cook_default", insight);
  if (fallback) {
    return fallback;
  }

  return {
    theme: "home_cook_default",
    praise: "又把一家的餐桌安排妥了，辛苦啦。",
    insight: "柴米油盐里藏着的，都是您对家人的爱。",
    tip: null,
    closing: `——${CLOSING_NOTE_BRAND}，愿您每一次采购都顺心、满意。`,
    full_text: joinNote([
      "又把一家的餐桌安排妥了，辛苦啦。",
      "柴米油盐里藏着的，都是您对家人的爱。",
      `——${CLOSING_NOTE_BRAND}，愿您每一次采购都顺心、满意。`,
    ]),
  };
}

export function previewClosingNoteFromTemplate(
  template: {
    praise: string;
    insight: string;
    tip: string | null;
    closing: string;
  },
  theme: ClosingNoteTheme = "home_cook_default"
): HouningClosingNote {
  const vars = CLOSING_NOTE_PREVIEW_VARS;
  const praise = substituteClosingNotePlaceholders(template.praise, vars);
  const insightText = substituteClosingNotePlaceholders(template.insight, vars);
  const tip =
    theme === "home_cook_default" || !template.tip?.trim()
      ? null
      : substituteClosingNotePlaceholders(template.tip, vars);
  const closing = substituteClosingNotePlaceholders(template.closing, vars);
  return {
    theme,
    praise,
    insight: insightText,
    tip,
    closing,
    full_text: joinNote([praise, insightText, tip ?? "", closing]),
  };
}

export async function attachHouningClosingNote(
  userId: string,
  productIds: string[]
): Promise<HouningClosingNote> {
  const draft = buildHouningClosingNote(userId, productIds);
  const note = await polishHouningClosingNote(draft);
  createNotification({
    userId,
    eventType: "houning_closing_note",
    title: "厚宁想对您说",
    body: note.full_text,
    payload: {
      link_path: "/recommendations",
      closing_note_theme: note.theme,
    },
    sendWechat: false,
    bypassListPushCheck: true,
  });
  return note;
}
