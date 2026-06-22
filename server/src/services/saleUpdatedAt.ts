import { getDb } from "../db/connection.js";

const META_LAST_SYNC = "inventory_last_sync_at";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function formatSaleUpdatedAtIso(iso: string | null | undefined): string {
  if (!iso?.trim()) {
    return "今日 09:00 更新";
  }

  const synced = new Date(iso);
  if (Number.isNaN(synced.getTime())) {
    return "今日 09:00 更新";
  }

  const now = new Date();
  const isToday = synced.toDateString() === now.toDateString();
  const time = `${pad2(synced.getHours())}:${pad2(synced.getMinutes())}`;

  if (isToday) {
    return `今日 ${time} 更新`;
  }

  return `${pad2(synced.getMonth() + 1)}-${pad2(synced.getDate())} ${time} 更新`;
}

export function getSaleUpdatedAtLabel(): string {
  const row = getDb()
    .prepare(`SELECT meta_value FROM app_meta WHERE meta_key = ?`)
    .get(META_LAST_SYNC) as { meta_value: string } | undefined;

  return formatSaleUpdatedAtIso(row?.meta_value);
}
