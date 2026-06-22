import { getDb } from "../db/connection.js";
import { getPriceWatchAdminStats } from "./priceWatches.js";

export interface PriceInsights {
  period_days: number;
  price_events: {
    total: number;
    by_source: { source: string; count: number }[];
    daily: { date: string; count: number; avg_delta: number }[];
  };
  watches: ReturnType<typeof getPriceWatchAdminStats>;
  recent_events: {
    event_id: string;
    product_id: string;
    product_name: string;
    old_price: number;
    new_price: number;
    source: string;
    silent: boolean;
    created_at: string;
  }[];
}

export function getPriceInsights(days = 7): PriceInsights {
  const period = Math.min(Math.max(days, 1), 90);
  const since = new Date(Date.now() - period * 24 * 60 * 60 * 1000).toISOString();
  const db = getDb();

  const total = (
    db
      .prepare(`SELECT COUNT(*) AS n FROM price_events WHERE created_at >= ?`)
      .get(since) as { n: number }
  ).n;

  const by_source = db
    .prepare(
      `SELECT source, COUNT(*) AS count FROM price_events
       WHERE created_at >= ? GROUP BY source ORDER BY count DESC`
    )
    .all(since) as { source: string; count: number }[];

  const daily = db
    .prepare(
      `SELECT substr(created_at, 1, 10) AS date,
              COUNT(*) AS count,
              AVG(price_delta) AS avg_delta
       FROM price_events
       WHERE created_at >= ?
       GROUP BY substr(created_at, 1, 10)
       ORDER BY date ASC`
    )
    .all(since) as { date: string; count: number; avg_delta: number }[];

  const recent_events = db
    .prepare(
      `SELECT e.event_id, e.product_id, p.product_name, e.old_price, e.new_price,
              e.source, e.silent, e.created_at
       FROM price_events e
       JOIN products p ON p.product_id = e.product_id
       WHERE e.created_at >= ?
       ORDER BY e.created_at DESC
       LIMIT 30`
    )
    .all(since) as PriceInsights["recent_events"];

  return {
    period_days: period,
    price_events: {
      total,
      by_source,
      daily,
    },
    watches: getPriceWatchAdminStats(),
    recent_events: recent_events.map((row) => ({
      ...row,
      silent: Boolean(row.silent),
    })),
  };
}
