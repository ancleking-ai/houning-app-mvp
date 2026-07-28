import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";

export interface AnalyticsEventInput {
  user_id?: string | null;
  session_id?: string | null;
  event_name: string;
  properties?: Record<string, unknown>;
  path?: string | null;
}

export interface AnalyticsEvent {
  event_id: string;
  user_id: string | null;
  session_id: string | null;
  event_name: string;
  properties: Record<string, unknown>;
  path: string | null;
  created_at: string;
}

export interface AnalyticsSummary {
  period_days: number;
  since: string;
  totals: Record<string, number>;
  funnel: {
    recipe_browse_views: number;
    recipe_added_to_list: number;
    shopping_list_generated: number;
    shopping_list_to_store: number;
    purchase_completed: number;
  };
  plaza_funnel: {
    feed_views: number;
    follow_tab_views: number;
    post_views: number;
    interactions: number;
    same_list_added: number;
    shared: number;
  };
  daily: { date: string; events: number }[];
}

function nowIso(): string {
  return new Date().toISOString();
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

export function recordAnalyticsEvent(input: AnalyticsEventInput): AnalyticsEvent {
  const event_id = randomUUID();
  const created_at = nowIso();

  getDb()
    .prepare(
      `INSERT INTO analytics_events (
         event_id, user_id, session_id, event_name, properties, path, created_at
       ) VALUES (
         @event_id, @user_id, @session_id, @event_name, @properties, @path, @created_at
       )`
    )
    .run({
      event_id,
      user_id: input.user_id ?? null,
      session_id: input.session_id ?? null,
      event_name: input.event_name,
      properties: JSON.stringify(input.properties ?? {}),
      path: input.path ?? null,
      created_at,
    });

  return {
    event_id,
    user_id: input.user_id ?? null,
    session_id: input.session_id ?? null,
    event_name: input.event_name,
    properties: input.properties ?? {},
    path: input.path ?? null,
    created_at,
  };
}

export function recordAnalyticsEvents(events: AnalyticsEventInput[]): number {
  const insert = getDb().prepare(
    `INSERT INTO analytics_events (
       event_id, user_id, session_id, event_name, properties, path, created_at
     ) VALUES (
       @event_id, @user_id, @session_id, @event_name, @properties, @path, @created_at
     )`
  );

  const tx = getDb().transaction((batch: AnalyticsEventInput[]) => {
    for (const input of batch) {
      insert.run({
        event_id: randomUUID(),
        user_id: input.user_id ?? null,
        session_id: input.session_id ?? null,
        event_name: input.event_name,
        properties: JSON.stringify(input.properties ?? {}),
        path: input.path ?? null,
        created_at: nowIso(),
      });
    }
  });

  tx(events);
  return events.length;
}

function countEventsSince(eventName: string, since: string): number {
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS n FROM analytics_events
       WHERE event_name = ? AND datetime(created_at) >= datetime(?)`
    )
    .get(eventName, since) as { n: number };
  return row.n;
}

function countPageViewsSince(path: string, since: string): number {
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS n FROM analytics_events
       WHERE event_name = 'page_view' AND path = ? AND datetime(created_at) >= datetime(?)`
    )
    .get(path, since) as { n: number };
  return row.n;
}

export function getAnalyticsSummary(days = 7): AnalyticsSummary {
  const period_days = Math.min(Math.max(days, 1), 90);
  const sinceDate = new Date();
  sinceDate.setDate(sinceDate.getDate() - period_days);
  const since = sinceDate.toISOString();

  const eventNames = [
    "page_view",
    "product_toggled",
    "product_search",
    "product_search_no_results",
    "recipe_viewed",
    "recipe_added_to_list",
    "shopping_list_generated",
    "shopping_list_to_store",
    "purchase_completed",
    "cart_viewed",
    "plaza_feed_viewed",
    "plaza_post_viewed",
    "plaza_post_liked",
    "plaza_post_favorited",
    "plaza_post_commented",
    "plaza_post_shared",
    "plaza_same_list_added",
    "plaza_follow_tab_viewed",
    "plaza_recipe_cluster_viewed",
    "meal_plan_generated",
    "meal_plan_applied_to_list",
    "care_loop_hub_view",
    "care_loop_hub_click_checkin",
    "care_loop_hub_click_jar",
    "care_checkin_jar_credit",
    "care_pending_release",
    "care_badge_unlock",
    "care_jar_goal_created",
    "care_jar_redeem",
    "cash_checkin",
  ];

  const totals: Record<string, number> = {};
  for (const name of eventNames) {
    totals[name] = countEventsSince(name, since);
  }

  const dailyRows = getDb()
    .prepare(
      `SELECT substr(created_at, 1, 10) AS date, COUNT(*) AS events
       FROM analytics_events
       WHERE datetime(created_at) >= datetime(?)
       GROUP BY substr(created_at, 1, 10)
       ORDER BY date ASC`
    )
    .all(since) as { date: string; events: number }[];

  return {
    period_days,
    since,
    totals,
    funnel: {
      recipe_browse_views: countPageViewsSince("/recipes", since),
      recipe_added_to_list: totals.recipe_added_to_list ?? 0,
      shopping_list_generated: totals.shopping_list_generated ?? 0,
      shopping_list_to_store: totals.shopping_list_to_store ?? 0,
      purchase_completed: totals.purchase_completed ?? 0,
    },
    plaza_funnel: {
      feed_views: totals.plaza_feed_viewed ?? 0,
      follow_tab_views: totals.plaza_follow_tab_viewed ?? 0,
      post_views: totals.plaza_post_viewed ?? 0,
      interactions:
        (totals.plaza_post_liked ?? 0) +
        (totals.plaza_post_favorited ?? 0) +
        (totals.plaza_post_commented ?? 0),
      same_list_added: totals.plaza_same_list_added ?? 0,
      shared: totals.plaza_post_shared ?? 0,
    },
    daily: dailyRows,
  };
}
