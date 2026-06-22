export function formatBuyingCount(count: number): string {
  if (count >= 100) {
    return "99+";
  }
  return String(count);
}

export function formatBuyingLabel(count: number): string {
  return `${formatBuyingCount(count)} 人正在买`;
}

/** 拼多多风格销量文案 */
export function formatSoldLabel(count: number): string {
  if (count <= 0) {
    return "";
  }
  if (count >= 100) {
    return "已拼 99+ 件";
  }
  return `已拼 ${count} 件`;
}

/** Feed 卡片：有销量用「已拼」，否则用「正在买」 */
export function formatFeedSocialLabel(count: number): string {
  if (count <= 0) {
    return "本店热卖";
  }
  if (count >= 8) {
    return formatSoldLabel(count);
  }
  return formatBuyingLabel(count);
}
