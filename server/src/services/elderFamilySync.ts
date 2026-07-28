import { createNotification } from "./notifications.js";
import {
  getMergedPurchasePolicyForElder,
  listFamilyNotifyTargets,
} from "./caregiverPurchasePolicy.js";
import { getUserById } from "./users.js";
import { getElderModeConfig } from "./elderModeConfig.js";
import { getProductById } from "./products.js";

function elderDisplayName(userId: string): string {
  const user = getUserById(userId);
  return (
    user?.delivery_contact_name?.trim() ||
    user?.wechat_nickname?.trim() ||
    "家人"
  );
}

export function notifyFamilyAiPurchase(input: {
  elder_user_id: string;
  product_names: string[];
  source: "assistant" | "checkout" | "anomaly";
  order_id?: string;
  amount?: number;
}): number {
  const policy = getMergedPurchasePolicyForElder(input.elder_user_id);
  if (policy && !policy.notify_on_ai_order && input.source === "assistant") {
    return 0;
  }

  const targets = listFamilyNotifyTargets(input.elder_user_id);
  if (targets.length === 0) {
    return 0;
  }

  const name = elderDisplayName(input.elder_user_id);
  const productText = input.product_names.slice(0, 3).join("、");
  const more =
    input.product_names.length > 3 ? `等 ${input.product_names.length} 件` : "";

  let title = `${name}让小宁帮忙买了东西`;
  let body = `${name}通过小宁加入了：${productText}${more}。可在家庭组查看清单。`;

  if (input.source === "checkout") {
    title = `${name}完成了一笔配送订单`;
    body = `${name}下单了 ${productText}${more}${
      input.amount != null ? `，实付 ¥${input.amount.toFixed(2)}` : ""
    }。`;
  }
  if (input.source === "anomaly") {
    title = `${name}有一笔偏大额订单待确认`;
    body = `${name}准备支付 ${
      input.amount != null ? `¥${input.amount.toFixed(2)}` : "一笔较大金额"
    }（${productText}${more}）。如需协助请联系门店或直接电话确认。`;
  }

  for (const target of targets) {
    createNotification({
      userId: target.user_id,
      eventType: "elder_family_sync",
      title,
      body,
      payload: {
        actor_user_id: input.elder_user_id,
        actor_display_name: name,
        link_path: "/settings",
        product_count: input.product_names.length,
        purchase_id: input.order_id,
      },
      bypassListPushCheck: true,
    });
  }

  return targets.length;
}

export function evaluateElderOrderAnomaly(input: {
  user_id: string;
  payable: number;
  product_ids: string[];
}): {
  is_anomaly: boolean;
  reasons: string[];
  threshold: number;
  suggest_notify_family: boolean;
} {
  const config = getElderModeConfig();
  const threshold = config.anomaly_amount_yuan;
  const reasons: string[] = [];

  if (input.payable >= threshold) {
    reasons.push(`实付 ¥${input.payable.toFixed(2)} 超过平时提醒线 ¥${threshold}`);
  }

  const policy = getMergedPurchasePolicyForElder(input.user_id);
  for (const productId of input.product_ids) {
    const product = getProductById(productId);
    if (!product) {
      continue;
    }
    if (policy?.blocked_product_ids.includes(product.product_id)) {
      reasons.push(`含家人限制商品「${product.product_name}」`);
    }
    const category = product.category ?? "";
    if (
      category &&
      (policy?.blocked_categories.some(
        (blocked) => category === blocked || category.includes(blocked)
      ) ||
        config.excluded_categories.some(
          (blocked) => category === blocked || category.includes(blocked)
        ))
    ) {
      reasons.push(`含受限类目「${category}」商品`);
    }
  }

  return {
    is_anomaly: reasons.length > 0,
    reasons: [...new Set(reasons)],
    threshold,
    suggest_notify_family: listFamilyNotifyTargets(input.user_id).length > 0,
  };
}
