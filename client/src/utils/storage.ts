const USER_ID_KEY = "user_id";
const SESSION_TOKEN_KEY = "session_token";
const SELECTED_RECIPES_KEY = "selected_recipes";
const SELECTED_PRODUCTS_KEY = "selected_products";
const LAST_SUGGESTIONS_KEY = "last_recipe_suggestions";

export function getStoredUserId(): string | null {
  return localStorage.getItem(USER_ID_KEY);
}

export function setStoredUserId(userId: string): void {
  localStorage.setItem(USER_ID_KEY, userId);
}

export function clearStoredUserId(): void {
  localStorage.removeItem(USER_ID_KEY);
}

export function getStoredSessionToken(): string | null {
  return localStorage.getItem(SESSION_TOKEN_KEY);
}

export function setStoredSessionToken(token: string): void {
  localStorage.setItem(SESSION_TOKEN_KEY, token);
}

export function clearStoredSessionToken(): void {
  localStorage.removeItem(SESSION_TOKEN_KEY);
}

export function clearAuthStorage(): void {
  localStorage.removeItem(USER_ID_KEY);
  localStorage.removeItem(SESSION_TOKEN_KEY);
}

export function getSelectedRecipes(): string[] {
  try {
    const raw = sessionStorage.getItem(SELECTED_RECIPES_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function setSelectedRecipes(recipeIds: string[]): void {
  sessionStorage.setItem(SELECTED_RECIPES_KEY, JSON.stringify(recipeIds));
}

export function addSelectedRecipe(recipeId: string): string[] {
  const current = getSelectedRecipes();
  if (current.includes(recipeId)) {
    return current;
  }
  const next = [...current, recipeId];
  setSelectedRecipes(next);
  return next;
}

export function removeSelectedRecipe(recipeId: string): string[] {
  const next = getSelectedRecipes().filter((id) => id !== recipeId);
  setSelectedRecipes(next);
  return next;
}

export function getSelectedProducts(): string[] {
  try {
    const raw = sessionStorage.getItem(SELECTED_PRODUCTS_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function setSelectedProducts(productIds: string[]): void {
  sessionStorage.setItem(SELECTED_PRODUCTS_KEY, JSON.stringify(productIds));
}

export function setLastSuggestions(
  recipes: import("../types/api.js").RecipeSummary[]
): void {
  sessionStorage.setItem(LAST_SUGGESTIONS_KEY, JSON.stringify(recipes));
}

export interface LastPurchaseContext {
  completed_at: string;
  product_ids: string[];
  product_names: string[];
  recipe_count: number;
  recommendation_context?: string | null;
  source_ref?: string | null;
  source_type?: "delivery_order" | "pos_purchase" | null;
  care_savings?: import("../types/api.js").CareSavingsCreditResult | null;
  houning_closing_note?: import("../types/api.js").HouningClosingNote | null;
}

const LAST_PURCHASE_KEY = "last_purchase_context";

export function setLastPurchaseContext(context: LastPurchaseContext): void {
  sessionStorage.setItem(LAST_PURCHASE_KEY, JSON.stringify(context));
}

export function getLastPurchaseContext(): LastPurchaseContext | null {
  try {
    const raw = sessionStorage.getItem(LAST_PURCHASE_KEY);
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as LastPurchaseContext;
  } catch {
    return null;
  }
}

export function clearLastPurchaseContext(): void {
  sessionStorage.removeItem(LAST_PURCHASE_KEY);
}

const POST_PURCHASE_ASSISTANT_KEY = "post_purchase_assistant_pushed";

export function markPostPurchaseAssistantPushed(completedAt: string): void {
  sessionStorage.setItem(POST_PURCHASE_ASSISTANT_KEY, completedAt);
}

export function shouldPushPostPurchaseAssistant(completedAt: string | null): boolean {
  if (!completedAt) {
    return false;
  }
  return sessionStorage.getItem(POST_PURCHASE_ASSISTANT_KEY) !== completedAt;
}

export function clearPostPurchaseAssistantPushed(): void {
  sessionStorage.removeItem(POST_PURCHASE_ASSISTANT_KEY);
}

export function getLastSuggestions(): import("../types/api.js").RecipeSummary[] {
  try {
    const raw = sessionStorage.getItem(LAST_SUGGESTIONS_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as import("../types/api.js").RecipeSummary[]) : [];
  } catch {
    return [];
  }
}

const PLAZA_SHARE_DISMISS_KEY = "plaza_share_dismissed_at";

export function markPlazaShareDismissed(purchaseCompletedAt: string): void {
  localStorage.setItem(PLAZA_SHARE_DISMISS_KEY, purchaseCompletedAt);
}

export function isPlazaShareDismissed(purchaseCompletedAt: string | null): boolean {
  if (!purchaseCompletedAt) {
    return true;
  }
  return localStorage.getItem(PLAZA_SHARE_DISMISS_KEY) === purchaseCompletedAt;
}

export function formatCategoryTags(categoryTags: string): string {
  return categoryTags.split("|").join(" ");
}

export function parseSteps(steps: string): string[] {
  return steps
    .split(/(?<=[。！？])/)
    .map((step) => step.trim())
    .filter(Boolean);
}

const CARD_COLORS = [
  "bg-primary-600",
  "bg-primary-500",
  "bg-primary-700",
  "bg-emerald-600",
  "bg-green-600",
  "bg-teal-600",
  "bg-lime-700",
];

export function getRecipeCardColor(recipeId: string): string {
  let hash = 0;
  for (let i = 0; i < recipeId.length; i += 1) {
    hash = (hash + recipeId.charCodeAt(i)) % CARD_COLORS.length;
  }
  return CARD_COLORS[hash];
}
