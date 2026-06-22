import { getTopPosProductIds } from "./memberSignals.js";

export interface PostPurchaseOwnedContext {
  cart_product_ids: string[];
  pos_boost_product_ids: string[];
  owned_product_ids: string[];
}

/** 购后覆盖率：本次购物车为主，合并近 30 天 POS 常购 Top-N 作弱 boost */
export function buildPostPurchaseOwnedContext(input: {
  cart_product_ids: string[];
  user_id?: string;
  pos_top_n?: number;
  pos_lookback_days?: number;
}): PostPurchaseOwnedContext {
  const cart = [...new Set(input.cart_product_ids.filter(Boolean))];
  const posBoost =
    input.user_id?.trim()
      ? getTopPosProductIds(
          input.user_id.trim(),
          input.pos_top_n ?? 5,
          input.pos_lookback_days ?? 30
        ).filter((id) => !cart.includes(id))
      : [];

  return {
    cart_product_ids: cart,
    pos_boost_product_ids: posBoost,
    owned_product_ids: [...new Set([...cart, ...posBoost])],
  };
}
