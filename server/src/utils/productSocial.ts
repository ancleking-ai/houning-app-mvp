/** 模拟「正在买」人数（稳定可复现，随时段微调） */
export function getBuyingCount(productId: string): number {
  let hash = 0;
  for (let i = 0; i < productId.length; i += 1) {
    hash = (hash << 5) - hash + productId.charCodeAt(i);
    hash |= 0;
  }

  const base = 6 + (Math.abs(hash) % 89);
  const hour = new Date().getHours();
  const peak = hour >= 10 && hour <= 20 ? 12 : 0;
  const minuteJitter = Math.floor(Date.now() / 600_000) % 8;

  return base + peak + minuteJitter;
}

export function formatBuyingCount(count: number): string {
  if (count >= 100) {
    return "99+";
  }
  return String(count);
}
