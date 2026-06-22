import { dispatchOpenAssistant } from "./assistantBridge";
import {
  markPostPurchaseAssistantPushed,
  shouldPushPostPurchaseAssistant,
} from "./storage";
import { toAssistantNotifyCoverage, type CoverageHintInput } from "./coverageHint";

export interface PostPurchaseAssistantPushInput extends CoverageHintInput {
  completedAt: string;
  recipeId: string;
  recipeName: string;
  productCount?: number;
  isWechatLoggedIn: boolean;
  delayMs?: number;
}

export function schedulePostPurchaseAssistantPush(
  input: PostPurchaseAssistantPushInput
): void {
  if (!shouldPushPostPurchaseAssistant(input.completedAt)) {
    return;
  }

  markPostPurchaseAssistantPushed(input.completedAt);

  const delay = input.delayMs ?? 1400;

  window.setTimeout(() => {
    if (input.isWechatLoggedIn) {
      dispatchOpenAssistant({
        assistant_notify: {
          type: "post_purchase",
          recipe_id: input.recipeId,
          recipe_name: input.recipeName,
          product_count: input.productCount ?? null,
          ...toAssistantNotifyCoverage(input),
        },
      });
    }
  }, delay);
}

export function buildPostPurchaseAssistantNotify(
  input: CoverageHintInput & {
    recipeId: string;
    recipeName: string;
    productCount?: number;
  }
): Record<string, unknown> {
  return {
    assistant_notify: {
      type: "post_purchase",
      recipe_id: input.recipeId,
      recipe_name: input.recipeName,
      product_count: input.productCount ?? null,
      ...toAssistantNotifyCoverage(input),
    },
  };
}
