/** Classify pantry staples / seasonings — excluded from main-ingredient coverage. */
const SEASONING_CATEGORY_PATTERN = /调味|香料|粮油/;
const SEASONING_NAME_PATTERN =
  /^(生抽|老抽|食盐|白糖|料酒|醋|蚝油|豆瓣酱|八角|花椒|食用油|生姜|大葱|大蒜|葱花|小葱|香菜|少许|适量)/;

const MAIN_CATEGORY_PATTERN = /蔬菜|肉类|水产|蛋|豆制品|主食|预制|快手|禽|猪|牛|羊|鱼|虾|蟹|菌|水果|奶/;

export type IngredientRole = "main" | "aux" | "seasoning";

export function isSeasoningProduct(
  category: string | null | undefined,
  productName: string
): boolean {
  const cat = category ?? "";
  const name = productName.trim();
  if (SEASONING_CATEGORY_PATTERN.test(cat)) {
    return true;
  }
  if (name === "生姜" || name === "大葱" || name === "大蒜") {
    return true;
  }
  if (SEASONING_NAME_PATTERN.test(name)) {
    return true;
  }
  if (name.includes("少许") || name.includes("适量")) {
    return true;
  }
  return false;
}

export function inferIngredientRole(input: {
  category: string | null | undefined;
  productName: string;
  unit?: string;
  quantity?: number;
}): IngredientRole {
  const unit = input.unit?.trim() ?? "";
  if (unit === "少许" || unit === "适量") {
    return "seasoning";
  }
  if (isSeasoningProduct(input.category, input.productName)) {
    return "seasoning";
  }

  const name = input.productName.trim();
  if (/^(生姜|大葱|大蒜|葱花|小葱|香菜|洋葱|干辣椒|花椒|八角)$/.test(name)) {
    return "aux";
  }

  const category = input.category ?? "";
  if (MAIN_CATEGORY_PATTERN.test(category)) {
    return "main";
  }

  const qty = input.quantity ?? 1;
  if (qty <= 0.12) {
    return "aux";
  }

  return "main";
}

export function coverageWeight(role: IngredientRole): number {
  if (role === "main") {
    return 2;
  }
  if (role === "aux") {
    return 1;
  }
  return 0;
}

export function isValidIngredientRole(value: string): value is IngredientRole {
  return value === "main" || value === "aux" || value === "seasoning";
}

export function splitMainAndSeasoning<T extends { role?: IngredientRole; is_seasoning?: boolean }>(
  ingredients: T[]
): { main: T[]; seasoning: T[] } {
  const main: T[] = [];
  const seasoning: T[] = [];
  for (const item of ingredients) {
    const role = item.role ?? (item.is_seasoning ? "seasoning" : "main");
    if (role === "seasoning") {
      seasoning.push(item);
    } else {
      main.push(item);
    }
  }
  return { main, seasoning };
}
