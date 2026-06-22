import { getDb } from "../db/connection.js";

export interface ListMatchSession {
  purchased_at: string;
  source: "pos" | "app";
  list_size: number;
  match_count: number;
  list_match_rate: number;
}

export interface ListMatchMetrics {
  session_count: number;
  high_match_sessions: number;
  avg_match_rate: number;
  sessions: ListMatchSession[];
}

function parseJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function parseProperties(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function productIdsFromProperties(props: Record<string, unknown>): string[] {
  const ids = props.product_ids;
  if (!Array.isArray(ids)) {
    return [];
  }
  return ids.filter((id): id is string => typeof id === "string");
}

function matchRate(listIds: string[], purchaseIds: string[]): ListMatchSession | null {
  const listSet = new Set(listIds);
  if (listSet.size === 0 || purchaseIds.length === 0) {
    return null;
  }
  const purchaseSet = new Set(purchaseIds);
  let match_count = 0;
  for (const id of listSet) {
    if (purchaseSet.has(id)) {
      match_count += 1;
    }
  }
  return {
    purchased_at: "",
    source: "app",
    list_size: listSet.size,
    match_count,
    list_match_rate: match_count / listSet.size,
  };
}

interface ListIntentEvent {
  created_at: string;
  product_ids: string[];
}

function loadListIntentEvents(userId: string, since: string): ListIntentEvent[] {
  const rows = getDb()
    .prepare(
      `SELECT event_name, properties, created_at FROM analytics_events
       WHERE user_id = ? AND datetime(created_at) >= datetime(?)
         AND event_name IN ('shopping_list_to_store', 'purchase_completed')
       ORDER BY datetime(created_at) ASC`
    )
    .all(userId, since) as { event_name: string; properties: string; created_at: string }[];

  const events: ListIntentEvent[] = [];
  for (const row of rows) {
    if (row.event_name !== "shopping_list_to_store") {
      continue;
    }
    const product_ids = productIdsFromProperties(parseProperties(row.properties));
    if (product_ids.length > 0) {
      events.push({ created_at: row.created_at, product_ids });
    }
  }
  return events;
}

function findListBefore(
  events: ListIntentEvent[],
  purchasedAt: string,
  windowHours = 48
): string[] | null {
  const purchaseTime = new Date(purchasedAt).getTime();
  if (Number.isNaN(purchaseTime)) {
    return null;
  }
  const windowMs = windowHours * 60 * 60 * 1000;
  let best: ListIntentEvent | null = null;
  for (const event of events) {
    const eventTime = new Date(event.created_at).getTime();
    if (Number.isNaN(eventTime)) {
      continue;
    }
    const delta = purchaseTime - eventTime;
    if (delta >= 0 && delta <= windowMs) {
      if (!best || eventTime > new Date(best.created_at).getTime()) {
        best = event;
      }
    }
  }
  return best?.product_ids ?? null;
}

export function computeListMatchMetrics(userId: string, lookbackDays = 90): ListMatchMetrics {
  const since = new Date();
  since.setDate(since.getDate() - lookbackDays);
  const sinceIso = since.toISOString();

  const listEvents = loadListIntentEvents(userId, sinceIso);
  const sessions: ListMatchSession[] = [];

  const posRows = getDb()
    .prepare(
      `SELECT purchased_at, product_ids FROM pos_purchases
       WHERE user_id = ? AND datetime(purchased_at) >= datetime(?)
       ORDER BY datetime(purchased_at) DESC`
    )
    .all(userId, sinceIso) as { purchased_at: string; product_ids: string }[];

  for (const row of posRows) {
    const listIds = findListBefore(listEvents, row.purchased_at);
    if (!listIds) {
      continue;
    }
    const matched = matchRate(listIds, parseJsonArray(row.product_ids));
    if (matched) {
      sessions.push({ ...matched, purchased_at: row.purchased_at, source: "pos" });
    }
  }

  const purchaseEvents = getDb()
    .prepare(
      `SELECT properties, created_at FROM analytics_events
       WHERE user_id = ? AND event_name = 'purchase_completed'
         AND datetime(created_at) >= datetime(?)
       ORDER BY datetime(created_at) DESC`
    )
    .all(userId, sinceIso) as { properties: string; created_at: string }[];

  for (const row of purchaseEvents) {
    const purchasedIds = productIdsFromProperties(parseProperties(row.properties));
    const listIds = findListBefore(listEvents, row.created_at);
    if (!listIds) {
      continue;
    }
    const matched = matchRate(listIds, purchasedIds);
    if (matched) {
      sessions.push({ ...matched, purchased_at: row.created_at, source: "app" });
    }
  }

  const high_match_sessions = sessions.filter((item) => item.list_match_rate >= 0.6).length;
  const avg_match_rate =
    sessions.length > 0
      ? sessions.reduce((sum, item) => sum + item.list_match_rate, 0) / sessions.length
      : 0;

  return {
    session_count: sessions.length,
    high_match_sessions,
    avg_match_rate: Math.round(avg_match_rate * 100) / 100,
    sessions: sessions.slice(0, 6),
  };
}
