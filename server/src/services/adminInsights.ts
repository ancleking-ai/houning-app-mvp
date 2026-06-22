import { getDb } from "../db/connection.js";

function sinceIso(days: number): string {
  const period = Math.min(Math.max(days, 1), 90);
  const date = new Date();
  date.setDate(date.getDate() - period);
  return date.toISOString();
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

function normalizeQuery(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : null;
}

export interface SearchTermStat {
  query: string;
  search_count: number;
  no_result_count: number;
}

export interface TopRecipeStat {
  recipe_id: string;
  recipe_name: string;
  views: number;
}

export interface CatalogHealthItem {
  id: string;
  name: string;
  detail?: string;
}

export interface CatalogHealth {
  products_without_recipe: CatalogHealthItem[];
  recipes_without_ingredients: CatalogHealthItem[];
  products_missing_photo: CatalogHealthItem[];
  recipes_missing_photo: CatalogHealthItem[];
}

export interface TopPlazaRecipeStat {
  recipe_id: string;
  recipe_name: string;
  post_count: number;
  total_likes: number;
}

export interface AdminInsights {
  period_days: number;
  since: string;
  search_terms: SearchTermStat[];
  top_recipes: TopRecipeStat[];
  top_plaza_recipes: TopPlazaRecipeStat[];
  catalog: CatalogHealth;
}

export function getSearchTermStats(days: number): SearchTermStat[] {
  const since = sinceIso(days);
  const rows = getDb()
    .prepare(
      `SELECT event_name, properties
       FROM analytics_events
       WHERE event_name IN ('product_search', 'product_search_no_results')
         AND datetime(created_at) >= datetime(?)`
    )
    .all(since) as { event_name: string; properties: string }[];

  const byQuery = new Map<string, SearchTermStat>();

  for (const row of rows) {
    const props = parseProperties(row.properties);
    const query = normalizeQuery(props.query);
    if (!query) {
      continue;
    }

    const stat = byQuery.get(query) ?? {
      query,
      search_count: 0,
      no_result_count: 0,
    };

    if (row.event_name === "product_search") {
      stat.search_count += 1;
    } else {
      stat.no_result_count += 1;
    }

    byQuery.set(query, stat);
  }

  return [...byQuery.values()].sort((a, b) => {
    const scoreA = a.no_result_count * 10 + a.search_count;
    const scoreB = b.no_result_count * 10 + b.search_count;
    return scoreB - scoreA;
  });
}

export function getTopRecipeViews(days: number, limit = 10): TopRecipeStat[] {
  const since = sinceIso(days);
  const rows = getDb()
    .prepare(
      `SELECT properties
       FROM analytics_events
       WHERE event_name = 'recipe_viewed'
         AND datetime(created_at) >= datetime(?)`
    )
    .all(since) as { properties: string }[];

  const counts = new Map<string, number>();
  for (const row of rows) {
    const props = parseProperties(row.properties);
    const recipeId =
      typeof props.recipe_id === "string" ? props.recipe_id.trim() : "";
    if (!recipeId) {
      continue;
    }
    counts.set(recipeId, (counts.get(recipeId) ?? 0) + 1);
  }

  if (counts.size === 0) {
    return [];
  }

  const recipeNames = getDb()
    .prepare(`SELECT recipe_id, recipe_name FROM recipes`)
    .all() as { recipe_id: string; recipe_name: string }[];
  const nameById = new Map(recipeNames.map((item) => [item.recipe_id, item.recipe_name]));

  return [...counts.entries()]
    .map(([recipe_id, views]) => ({
      recipe_id,
      recipe_name: nameById.get(recipe_id) ?? recipe_id,
      views,
    }))
    .sort((a, b) => b.views - a.views)
    .slice(0, limit);
}

function isPlaceholderImageUrl(url: string | null, id: string, folder: "products" | "recipes"): boolean {
  if (!url) {
    return true;
  }
  if (url.endsWith(".svg")) {
    return true;
  }
  if (url === `/${folder}/${id}.svg`) {
    return true;
  }
  return false;
}

export function getCatalogHealth(): CatalogHealth {
  const productsWithoutRecipe = getDb()
    .prepare(
      `SELECT p.product_id AS id, p.product_name AS name
       FROM products p
       LEFT JOIN recipe_ingredients ri ON ri.product_id = p.product_id
       WHERE ri.product_id IS NULL
       ORDER BY p.product_id
       LIMIT 30`
    )
    .all() as CatalogHealthItem[];

  const recipesWithoutIngredients = getDb()
    .prepare(
      `SELECT r.recipe_id AS id, r.recipe_name AS name
       FROM recipes r
       LEFT JOIN recipe_ingredients ri ON ri.recipe_id = r.recipe_id
       WHERE ri.recipe_id IS NULL
       ORDER BY r.recipe_id
       LIMIT 30`
    )
    .all() as CatalogHealthItem[];

  const productRows = getDb()
    .prepare(`SELECT product_id, product_name, image_url FROM products`)
    .all() as { product_id: string; product_name: string; image_url: string | null }[];

  const recipeRows = getDb()
    .prepare(`SELECT recipe_id, recipe_name, image_url FROM recipes`)
    .all() as { recipe_id: string; recipe_name: string; image_url: string | null }[];

  const productsMissingPhoto = productRows
    .filter((row) => isPlaceholderImageUrl(row.image_url, row.product_id, "products"))
    .slice(0, 30)
    .map((row) => ({ id: row.product_id, name: row.product_name }));

  const recipesMissingPhoto = recipeRows
    .filter((row) => isPlaceholderImageUrl(row.image_url, row.recipe_id, "recipes"))
    .slice(0, 30)
    .map((row) => ({ id: row.recipe_id, name: row.recipe_name }));

  return {
    products_without_recipe: productsWithoutRecipe,
    recipes_without_ingredients: recipesWithoutIngredients,
    products_missing_photo: productsMissingPhoto,
    recipes_missing_photo: recipesMissingPhoto,
  };
}

export function getTopPlazaRecipes(limit = 10): TopPlazaRecipeStat[] {
  const rows = getDb()
    .prepare(
      `SELECT p.recipe_id, r.recipe_name,
              COUNT(*) AS post_count,
              SUM(p.like_count) AS total_likes
       FROM dish_posts p
       JOIN recipes r ON r.recipe_id = p.recipe_id
       WHERE p.status = 'published' AND p.recipe_id IS NOT NULL
       GROUP BY p.recipe_id
       ORDER BY post_count DESC, total_likes DESC
       LIMIT ?`
    )
    .all(limit) as TopPlazaRecipeStat[];

  return rows;
}

export function getAdminInsights(days = 7): AdminInsights {
  const period_days = Math.min(Math.max(days, 1), 90);
  return {
    period_days,
    since: sinceIso(period_days),
    search_terms: getSearchTermStats(period_days),
    top_recipes: getTopRecipeViews(period_days),
    top_plaza_recipes: getTopPlazaRecipes(10),
    catalog: getCatalogHealth(),
  };
}
