import { api } from "../api/client";

export function formatSaleUpdatedAtLabel(iso: string | null | undefined): string {
  if (!iso?.trim()) {
    return "今日 09:00 更新";
  }

  const synced = new Date(iso);
  if (Number.isNaN(synced.getTime())) {
    return "今日 09:00 更新";
  }

  const now = new Date();
  const isToday = synced.toDateString() === now.toDateString();
  const time = `${String(synced.getHours()).padStart(2, "0")}:${String(synced.getMinutes()).padStart(2, "0")}`;

  if (isToday) {
    return `今日 ${time} 更新`;
  }

  const month = String(synced.getMonth() + 1).padStart(2, "0");
  const day = String(synced.getDate()).padStart(2, "0");
  return `${month}-${day} ${time} 更新`;
}

let cachedLabel: string | undefined;
let inflight: Promise<string> | null = null;

export async function fetchSaleUpdatedAtLabel(): Promise<string> {
  if (cachedLabel) {
    return cachedLabel;
  }
  if (inflight) {
    return inflight;
  }

  inflight = api
    .getInventoryStatus()
    .then((status) => formatSaleUpdatedAtLabel(status.synced_at))
    .catch(() => "今日 09:00 更新")
    .then((label) => {
      cachedLabel = label;
      return label;
    })
    .finally(() => {
      inflight = null;
    });

  return inflight;
}

export function setCachedSaleUpdatedAtLabel(label: string): void {
  cachedLabel = label;
}
