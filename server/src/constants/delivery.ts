/** 线上配送 MVP 配置（试点店） */
export const DELIVERY_MIN_ORDER = 29;
export const DELIVERY_FEE = 3;
export const FREE_DELIVERY_THRESHOLD = 50;
export const DELIVERY_STORE_NAME = "厚宁生活超市（试点店）";
export const DELIVERY_RADIUS_KM = 3;

export type DeliverySlotId = string;

export interface DeliverySlot {
  slot_id: DeliverySlotId;
  label: string;
  date_label: string;
  time_range: string;
}

const SLOT_WINDOWS: { startHour: number; endHour: number }[] = [
  { startHour: 11, endHour: 13 },
  { startHour: 17, endHour: 19 },
  { startHour: 19, endHour: 21 },
];

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function formatDateLabel(date: Date): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(date);
  target.setHours(0, 0, 0, 0);
  const diffDays = Math.round((target.getTime() - today.getTime()) / 86400000);
  if (diffDays === 0) {
    return "今天";
  }
  if (diffDays === 1) {
    return "明天";
  }
  return `${target.getMonth() + 1}月${target.getDate()}日`;
}

/** 生成未来 2 天可选配送时段 */
export function listDeliverySlots(now = new Date()): DeliverySlot[] {
  const slots: DeliverySlot[] = [];
  const cursor = new Date(now);

  for (let dayOffset = 0; dayOffset < 2 && slots.length < 6; dayOffset += 1) {
    const day = new Date(cursor);
    day.setDate(day.getDate() + dayOffset);
    day.setHours(0, 0, 0, 0);

    for (const window of SLOT_WINDOWS) {
      const slotStart = new Date(day);
      slotStart.setHours(window.startHour, 0, 0, 0);
      if (slotStart.getTime() <= now.getTime() + 30 * 60 * 1000) {
        continue;
      }

      const dateLabel = formatDateLabel(day);
      const timeRange = `${pad(window.startHour)}:00-${pad(window.endHour)}:00`;
      const slotId = `${day.toISOString().slice(0, 10)}_${window.startHour}-${window.endHour}`;

      slots.push({
        slot_id: slotId,
        label: `${dateLabel} ${timeRange}`,
        date_label: dateLabel,
        time_range: timeRange,
      });

      if (slots.length >= 6) {
        break;
      }
    }
  }

  return slots;
}

export function findDeliverySlot(slotId: string): DeliverySlot | null {
  return listDeliverySlots().find((slot) => slot.slot_id === slotId) ?? null;
}

export function calcDeliveryFee(subtotal: number): number {
  if (subtotal >= FREE_DELIVERY_THRESHOLD) {
    return 0;
  }
  return DELIVERY_FEE;
}

export function getDeliveryConfig() {
  return {
    store_name: DELIVERY_STORE_NAME,
    min_order: DELIVERY_MIN_ORDER,
    delivery_fee: DELIVERY_FEE,
    free_delivery_threshold: FREE_DELIVERY_THRESHOLD,
    delivery_radius_km: DELIVERY_RADIUS_KM,
    fulfillment_channel: "online_delivery" as const,
    payment_mode: "mock" as const,
    slots: listDeliverySlots(),
  };
}
