import { getDb } from "../db/connection.js";
import { getElderModeConfig } from "./elderModeConfig.js";
import { getProductById, searchProducts, type Product } from "./products.js";
import { listFrequentProductsForUser } from "./frequentProducts.js";
import {
  getMergedPurchasePolicyForElder,
  productBlockedByPolicy,
} from "./caregiverPurchasePolicy.js";
import { ELDER_HISTORY_LOOKBACK_DAYS } from "../constants/elderMode.js";

export interface ReorderCandidate {
  product_id: string;
  product_name: string;
  unit_price: number;
  image_url: string | null;
  purchase_count: number;
  match_reason: "history" | "catalog" | "frequent";
}

function parseProductIds(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is string => typeof id === "string");
    }
  } catch {
    // ignore
  }
  return [];
}

function isExcluded(product: Product, excluded: string[]): boolean {
  const category = product.category;
  if (!category) {
    return false;
  }
  return excluded.some(
    (blocked) => category === blocked || category.includes(blocked)
  );
}

/** 从口语里抽出商品关键词，如「买上次买的那个大米」→「大米」 */
export function extractReorderKeyword(text: string): string {
  let cleaned = text.trim();
  cleaned = cleaned
    .replace(
      /我想|我要|帮我|再买|买一下|来一份|来一袋|来一箱|来一瓶|来点|麻烦|请|上次|上次买的|那个|这个|老规格|一样的|同样的|再来|再点|加一个|加入清单|加入购物车/g,
      " "
    )
    .replace(/买|要/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // 去掉语气词尾
  cleaned = cleaned.replace(/[吗嘛呢吧啊哦呀～~]+$/g, "").trim();
  return cleaned.slice(0, 24);
}

export function isReorderIntent(text: string): boolean {
  return /买|再来|再点|加购|加入清单|上次|常买|那个/.test(text);
}

function aggregateHistoryCounts(userId: string): Map<string, number> {
  const since = new Date();
  since.setDate(since.getDate() - ELDER_HISTORY_LOOKBACK_DAYS);
  const sinceIso = since.toISOString();
  const counts = new Map<string, number>();

  const deliveryRows = getDb()
    .prepare(
      `SELECT product_ids FROM delivery_orders
       WHERE user_id = ?
         AND status IN ('paid', 'delivering', 'delivered')
         AND COALESCE(paid_at, created_at) >= ?`
    )
    .all(userId, sinceIso) as { product_ids: string }[];

  for (const row of deliveryRows) {
    for (const id of parseProductIds(row.product_ids)) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }

  const posRows = getDb()
    .prepare(
      `SELECT product_ids FROM pos_purchases
       WHERE user_id = ? AND purchased_at >= ?`
    )
    .all(userId, sinceIso) as { product_ids: string }[];

  for (const row of posRows) {
    for (const id of parseProductIds(row.product_ids)) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }

  return counts;
}

function scoreProductName(name: string, keyword: string): number {
  if (!keyword) {
    return 0;
  }
  if (name === keyword) {
    return 100;
  }
  if (name.includes(keyword)) {
    return 80;
  }
  if (keyword.includes(name) && name.length >= 2) {
    return 60;
  }
  // 逐字命中（短词）
  let hits = 0;
  for (const ch of keyword) {
    if (name.includes(ch)) {
      hits += 1;
    }
  }
  if (keyword.length > 0 && hits / keyword.length >= 0.6) {
    return 30 + hits;
  }
  return 0;
}

/**
 * 优先历史购买匹配；不足时用全站搜索 / 常买清单补齐，最多 3 个。
 */
export function matchReorderCandidates(
  userId: string,
  rawText: string,
  limit = 3
): { keyword: string; candidates: ReorderCandidate[] } {
  const keyword = extractReorderKeyword(rawText);
  const excluded = getElderModeConfig().excluded_categories;
  const historyCounts = aggregateHistoryCounts(userId);
  const scored = new Map<
    string,
    { score: number; reason: ReorderCandidate["match_reason"]; count: number }
  >();

  for (const [productId, count] of historyCounts) {
    const product = getProductById(productId);
    if (!product || isExcluded(product, excluded)) {
      continue;
    }
    const nameScore = keyword
      ? scoreProductName(product.product_name, keyword)
      : 20;
    if (nameScore <= 0 && keyword) {
      continue;
    }
    const score = nameScore + Math.min(count, 10) * 2;
    scored.set(productId, { score, reason: "history", count });
  }

  if (keyword) {
    for (const product of searchProducts(keyword).slice(0, 12)) {
      if (isExcluded(product, excluded)) {
        continue;
      }
      const nameScore = scoreProductName(product.product_name, keyword);
      if (nameScore <= 0) {
        continue;
      }
      const existing = scored.get(product.product_id);
      const nextScore = nameScore + (existing?.count ?? 0);
      if (!existing || nextScore > existing.score) {
        scored.set(product.product_id, {
          score: nextScore,
          reason: existing?.reason === "history" ? "history" : "catalog",
          count: existing?.count ?? 0,
        });
      }
    }
  }

  if (scored.size === 0) {
    const frequent = listFrequentProductsForUser(userId).products;
    for (const item of frequent.slice(0, limit)) {
      scored.set(item.product_id, {
        score: 10 + item.purchase_count,
        reason: "frequent",
        count: item.purchase_count,
      });
    }
  }

  const ranked = [...scored.entries()]
    .sort((a, b) => b[1].score - a[1].score || b[1].count - a[1].count)
    .slice(0, limit);

  const candidates: ReorderCandidate[] = [];
  const policy = getMergedPurchasePolicyForElder(userId);
  for (const [productId, meta] of ranked) {
    const product = getProductById(productId);
    if (!product) {
      continue;
    }
    if (productBlockedByPolicy(product, policy)) {
      continue;
    }
    candidates.push({
      product_id: product.product_id,
      product_name: product.product_name,
      unit_price: product.price,
      image_url: product.image_url,
      purchase_count: meta.count,
      match_reason: meta.reason,
    });
  }

  return { keyword, candidates };
}
