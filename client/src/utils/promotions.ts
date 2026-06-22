export interface SpendTier {
  threshold: number;
  discount: number;
  label: string;
}

export const SPEND_PROMO_TIERS: SpendTier[] = [
  { threshold: 80, discount: 15, label: "满80减15" },
  { threshold: 50, discount: 8, label: "满50减8" },
  { threshold: 30, discount: 3, label: "满30减3" },
];

export interface SpendPromoResult {
  subtotal: number;
  discount: number;
  payable: number;
  activeTier: SpendTier | null;
  nextTier: (SpendTier & { gap: number }) | null;
}

export function calcSpendPromotion(subtotal: number): SpendPromoResult {
  const rounded = Math.round(subtotal * 100) / 100;
  let activeTier: SpendTier | null = null;

  for (const tier of SPEND_PROMO_TIERS) {
    if (rounded >= tier.threshold) {
      activeTier = tier;
      break;
    }
  }

  const nextTierRaw = [...SPEND_PROMO_TIERS]
    .reverse()
    .find((tier) => rounded < tier.threshold);

  const discount = activeTier?.discount ?? 0;
  const payable = Math.max(0, Math.round((rounded - discount) * 100) / 100);

  return {
    subtotal: rounded,
    discount,
    payable,
    activeTier,
    nextTier: nextTierRaw
      ? { ...nextTierRaw, gap: Math.round((nextTierRaw.threshold - rounded) * 100) / 100 }
      : null,
  };
}

export function formatPromoBannerText(): string {
  return SPEND_PROMO_TIERS.map((tier) => tier.label)
    .reverse()
    .join(" · ");
}

export function formatSpendPromoHint(promo: SpendPromoResult): string {
  if (promo.subtotal <= 0) {
    return SPEND_PROMO_TIERS.map((tier) => tier.label)
      .reverse()
      .join(" · ");
  }
  if (promo.activeTier && !promo.nextTier) {
    return `已享${promo.activeTier.label}，实付更省`;
  }
  if (promo.activeTier && promo.nextTier) {
    return `已享${promo.activeTier.label} · 再买 ¥${promo.nextTier.gap.toFixed(2)} 可${promo.nextTier.label}`;
  }
  if (promo.nextTier) {
    return `再买 ¥${promo.nextTier.gap.toFixed(2)} 可${promo.nextTier.label}`;
  }
  return "";
}
