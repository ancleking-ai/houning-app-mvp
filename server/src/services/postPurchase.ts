import { buildRecommendationContextSummary } from "./recipeRecommendLabels.js";
import { getStoreRecommendContext } from "./recommendStoreContext.js";
import {
  getEffectiveHealthPreferences,
  getFamilyDietaryConstraintsForUser,
  getFamilyProfileStatus,
} from "./familyMembers.js";
import { getRecommendationsByProducts } from "./recipes.js";
import { notifyPurchaseCompleted } from "./listPush.js";
import { createFoodRemindersForPurchase } from "./foodReminders.js";
import { refreshMemberHabitTags } from "./memberHabitTags.js";
import {
  creditCareSavingsFromPurchase,
  type CareSavingsCreditResult,
} from "./careSavings.js";
import {
  attachHouningClosingNote,
  type HouningClosingNote,
} from "./postPurchaseClosingNote.js";
import type { RecipeRecommendation } from "./recipes.js";

export type FulfillmentChannel = "online_delivery" | "store_pos" | "manual_demo";

export interface PostPurchaseResult {
  purchase_completed_at: string;
  purchased_product_ids: string[];
  recipes: RecipeRecommendation[];
  recommendation_context: string | null;
  store_context: ReturnType<typeof getStoreRecommendContext>;
  fulfillment_channel: FulfillmentChannel;
  source_ref: string | null;
  care_savings?: CareSavingsCreditResult;
  houning_closing_note?: HouningClosingNote;
}

/** 购后统一入口：无论线上订单或线下小票，均走此流程 */
export async function runPostPurchaseFlow(input: {
  userId: string;
  productIds: string[];
  limit?: number;
  fulfillment_channel?: FulfillmentChannel;
  source_ref?: string | null;
}): Promise<PostPurchaseResult> {
  const productIds = [...new Set(input.productIds.filter(Boolean))];
  if (productIds.length === 0) {
    throw new Error("采购商品为空，无法生成购后推荐");
  }

  const completed_at = new Date().toISOString();
  const preferences = getEffectiveHealthPreferences(input.userId);
  const constraints = getFamilyDietaryConstraintsForUser(input.userId);
  const profileStatus = getFamilyProfileStatus(input.userId);
  const recipes = getRecommendationsByProducts(
    productIds,
    input.limit ?? 6,
    preferences,
    constraints,
    input.userId
  );

  notifyPurchaseCompleted(input.userId, productIds);
  createFoodRemindersForPurchase(input.userId, productIds, completed_at);
  refreshMemberHabitTags(input.userId);

  let care_savings: CareSavingsCreditResult | undefined;
  if (
    input.source_ref &&
    (input.fulfillment_channel ?? "manual_demo") === "online_delivery"
  ) {
    care_savings = creditCareSavingsFromPurchase({
      userId: input.userId,
      source_type: "delivery_order",
      source_ref: input.source_ref,
    });
  }

  const houning_closing_note = await attachHouningClosingNote(input.userId, productIds);

  return {
    purchase_completed_at: completed_at,
    purchased_product_ids: productIds,
    recipes,
    recommendation_context: buildRecommendationContextSummary(
      constraints,
      profileStatus?.profile_complete
    ),
    store_context: getStoreRecommendContext(),
    fulfillment_channel: input.fulfillment_channel ?? "manual_demo",
    source_ref: input.source_ref ?? null,
    care_savings,
    houning_closing_note,
  };
}
