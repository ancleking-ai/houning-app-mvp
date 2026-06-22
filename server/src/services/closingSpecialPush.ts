import { getDb } from "../db/connection.js";
import {
  STORE_HOURS,
  formatCloseTimeLabel,
  formatPushTimeLabel,
  getChinaDateKey,
  getChinaNow,
  getMinutesUntilClose,
  isBeforeStoreClose,
  isInClosingPushWindow,
} from "../constants/storeHours.js";
import { listOnSaleProducts, type Product } from "./products.js";
import { createNotification } from "./notifications.js";

const META_LAST_PUSH_DATE = "closing_special_push_date";

export interface ClosingSpecialDeal {
  product_id: string;
  product_name: string;
  price: number;
  list_price: number | null;
  unit: string | null;
  discount_percent: number | null;
}

export interface ClosingSpecialStatus {
  store_name: string;
  close_time: string;
  push_time: string;
  minutes_until_close: number;
  in_push_window: boolean;
  push_sent_today: boolean;
  deals: ClosingSpecialDeal[];
  deal_count: number;
  title: string | null;
  message: string | null;
}

function getMeta(key: string): string | null {
  const row = getDb()
    .prepare(`SELECT meta_value FROM app_meta WHERE meta_key = ?`)
    .get(key) as { meta_value: string } | undefined;
  return row?.meta_value ?? null;
}

function setMeta(key: string, value: string): void {
  getDb()
    .prepare(
      `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)
       ON CONFLICT(meta_key) DO UPDATE SET meta_value = excluded.meta_value`
    )
    .run(key, value);
}

function discountPercent(price: number, listPrice: number | null): number | null {
  if (listPrice == null || listPrice <= price) {
    return null;
  }
  return Math.round((1 - price / listPrice) * 100);
}

function mapDeal(product: Product): ClosingSpecialDeal {
  return {
    product_id: product.product_id,
    product_name: product.product_name,
    price: product.price,
    list_price: product.list_price,
    unit: product.unit,
    discount_percent: discountPercent(product.price, product.list_price),
  };
}

export function getClosingSpecialDeals(limit = 8): ClosingSpecialDeal[] {
  return listOnSaleProducts()
    .map(mapDeal)
    .sort((a, b) => (b.discount_percent ?? 0) - (a.discount_percent ?? 0))
    .slice(0, limit);
}

function buildDealPreview(deals: ClosingSpecialDeal[]): string {
  if (deals.length === 0) {
    return "今日特价好物";
  }
  const top = deals.slice(0, 3).map((deal) => {
    const unit = deal.unit ? `/${deal.unit}` : "";
    return `${deal.product_name}¥${deal.price.toFixed(2)}${unit}`;
  });
  const rest = deals.length - top.length;
  return rest > 0 ? `${top.join("、")} 等${deals.length}款` : top.join("、");
}

function buildClosingPushCopy(deals: ClosingSpecialDeal[], minutesUntilClose: number): {
  title: string;
  body: string;
} {
  const hours = Math.max(1, Math.round(minutesUntilClose / 60));
  const preview = buildDealPreview(deals);
  const title =
    minutesUntilClose <= 90
      ? `关门前特价 · 还剩约 ${hours} 小时`
      : "今日关门前的特价提醒";
  const body = `${STORE_HOURS.storeName} ${formatCloseTimeLabel()} 关门。${preview}，临期/特价食品抓紧带回家，错过今天等明天～`;
  return { title, body };
}

function userAlreadyNotifiedToday(userId: string, dateKey: string): boolean {
  const rows = getDb()
    .prepare(
      `SELECT payload FROM notifications
       WHERE user_id = ? AND event_type = 'closing_special_deals'
       ORDER BY datetime(created_at) DESC
       LIMIT 5`
    )
    .all(userId) as { payload: string }[];

  for (const row of rows) {
    try {
      const payload = JSON.parse(row.payload) as { push_date?: string };
      if (payload.push_date === dateKey) {
        return true;
      }
    } catch {
      // ignore malformed payload
    }
  }
  return false;
}

function listPushableUserIds(): string[] {
  return (
    getDb()
      .prepare(`SELECT user_id FROM users WHERE list_push_enabled = 1`)
      .all() as { user_id: string }[]
  ).map((row) => row.user_id);
}

export function getClosingSpecialStatus(userId?: string): ClosingSpecialStatus {
  const now = getChinaNow();
  const dateKey = getChinaDateKey(now);
  const deals = getClosingSpecialDeals();
  const minutesUntilClose = getMinutesUntilClose(now);
  const inWindow = isInClosingPushWindow(now) && isBeforeStoreClose(now);
  const pushSentToday = getMeta(META_LAST_PUSH_DATE) === dateKey;

  const userMessage = userId ? getUserClosingMessage(userId, dateKey) : null;
  const hasMessage =
    Boolean(userMessage) &&
    deals.length > 0 &&
    isBeforeStoreClose(now);

  return {
    store_name: STORE_HOURS.storeName,
    close_time: formatCloseTimeLabel(),
    push_time: formatPushTimeLabel(),
    minutes_until_close: Math.max(0, minutesUntilClose),
    in_push_window: inWindow,
    push_sent_today: pushSentToday,
    deals,
    deal_count: deals.length,
    title: hasMessage ? userMessage!.title : null,
    message: hasMessage ? userMessage!.body : null,
  };
}

function getUserClosingMessage(
  userId: string,
  dateKey: string
): { title: string; body: string } | null {
  const rows = getDb()
    .prepare(
      `SELECT title, body, payload FROM notifications
       WHERE user_id = ? AND event_type = 'closing_special_deals'
       ORDER BY datetime(created_at) DESC
       LIMIT 3`
    )
    .all(userId) as { title: string; body: string; payload: string }[];

  for (const row of rows) {
    try {
      const payload = JSON.parse(row.payload) as { push_date?: string };
      if (payload.push_date === dateKey) {
        return { title: row.title, body: row.body };
      }
    } catch {
      // ignore malformed payload
    }
  }
  return null;
}

export function processClosingSpecialPush(force = false): number {
  const now = getChinaNow();
  const dateKey = getChinaDateKey(now);

  if (!isBeforeStoreClose(now)) {
    return 0;
  }

  if (!force && !isInClosingPushWindow(now)) {
    return 0;
  }

  if (!force && getMeta(META_LAST_PUSH_DATE) === dateKey) {
    return 0;
  }

  const deals = getClosingSpecialDeals();
  if (deals.length === 0) {
    return 0;
  }

  const minutesUntilClose = getMinutesUntilClose(now);
  const { title, body } = buildClosingPushCopy(deals, minutesUntilClose);
  const userIds = listPushableUserIds();
  let sent = 0;

  for (const userId of userIds) {
    if (!force && userAlreadyNotifiedToday(userId, dateKey)) {
      continue;
    }
    const notification = createNotification({
      userId,
      eventType: "closing_special_deals",
      title,
      body,
      payload: {
        link_path: "/?highlight=flash-deals",
        product_count: deals.length,
        minutes_until_close: minutesUntilClose,
        close_time: formatCloseTimeLabel(),
        deal_product_ids: deals.map((d) => d.product_id),
        push_date: dateKey,
      },
      bypassListPushCheck: false,
    });
    if (notification) {
      sent += 1;
    }
  }

  if (sent > 0) {
    setMeta(META_LAST_PUSH_DATE, dateKey);
    console.log(
      `[closing-push] sent=${sent} deals=${deals.length} date=${dateKey} minutes_to_close=${minutesUntilClose}`
    );
  }

  return sent;
}
