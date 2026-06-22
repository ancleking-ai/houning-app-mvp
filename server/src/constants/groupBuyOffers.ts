/** 拼单商品配置：拼单价、成团人数、有效时长（小时） */
export interface GroupBuyOffer {
  group_price: number;
  target_size: number;
  duration_hours: number;
}

export const GROUP_BUY_OFFERS: Record<string, GroupBuyOffer> = {
  P003: { group_price: 3.28, target_size: 2, duration_hours: 24 },
  P011: { group_price: 1.48, target_size: 2, duration_hours: 24 },
  P020: { group_price: 18.8, target_size: 3, duration_hours: 48 },
  P022: { group_price: 32.9, target_size: 2, duration_hours: 24 },
  P028: { group_price: 26.8, target_size: 3, duration_hours: 48 },
  P054: { group_price: 9.9, target_size: 2, duration_hours: 24 },
};

export function getGroupBuyOffer(productId: string): GroupBuyOffer | null {
  return GROUP_BUY_OFFERS[productId] ?? null;
}

export function listGroupBuyProductIds(): string[] {
  return Object.keys(GROUP_BUY_OFFERS);
}
