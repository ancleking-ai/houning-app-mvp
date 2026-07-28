import type { CareGoalTemplate } from "../types/api";
import { formatPriceYuan } from "./price";

/** 未设目标时，按家庭档案推荐展示首页 banner 副文案 */
export function careJarEmptyBannerSubtitle(templates: CareGoalTemplate[]): string {
  const parentRecommended = templates.some(
    (item) => item.audience === "parent" && item.recommended
  );
  const childRecommended = templates.some(
    (item) => item.audience === "child" && item.recommended
  );

  if (parentRecommended && childRecommended) {
    return "爸妈和孩子的礼物，日常购物慢慢攒";
  }
  if (parentRecommended) {
    return "爸妈的营养礼，超市省钱就能攒";
  }
  if (childRecommended) {
    return "孩子的成长礼，日常购物慢慢攒";
  }
  return "把日常省钱攒成送给家人的礼物";
}

/** 购后推荐页 · 未设目标时的引导文案 */
export function careJarPostPurchaseNudge(
  templates: CareGoalTemplate[],
  orderSavedYuan: number
): string {
  const saved = formatPriceYuan(orderSavedYuan);
  const parentRecommended = templates.some(
    (item) => item.audience === "parent" && item.recommended
  );
  const childRecommended = templates.some(
    (item) => item.audience === "child" && item.recommended
  );
  const topRecommended = templates.find((item) => item.recommended);

  if (parentRecommended && childRecommended) {
    return `本单帮你省了 ${saved}，设个目标就能为家人攒礼物`;
  }
  if (parentRecommended) {
    return `本单帮你省了 ${saved}，顺手给爸妈设个营养小目标？`;
  }
  if (childRecommended) {
    return `本单帮你省了 ${saved}，给孩子设个成长礼物目标吧`;
  }
  if (topRecommended) {
    return `本单帮你省了 ${saved}，「${topRecommended.title}」等你来攒`;
  }
  return `本单帮你省了 ${saved}，设个目标就能攒起来`;
}

export function careJarPostPurchaseCta(templates: CareGoalTemplate[]): string {
  const parentRecommended = templates.some(
    (item) => item.audience === "parent" && item.recommended
  );
  const childRecommended = templates.some(
    (item) => item.audience === "child" && item.recommended
  );
  if (parentRecommended && !childRecommended) {
    return "给爸妈选目标";
  }
  if (childRecommended && !parentRecommended) {
    return "给孩子选目标";
  }
  return "选个礼物目标";
}

export function isCustomCareTemplateId(templateId: string): boolean {
  return templateId.startsWith("custom_");
}
