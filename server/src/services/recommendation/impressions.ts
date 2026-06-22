import { randomUUID } from "node:crypto";
import { getDb } from "../../db/connection.js";
import type { RecommendScene } from "./types.js";

function nowIso(): string {
  return new Date().toISOString();
}

export function recordRecommendationImpressions(
  userId: string | undefined,
  scene: RecommendScene,
  recipeIds: string[]
): void {
  if (!userId?.trim() || recipeIds.length === 0) {
    return;
  }

  try {
    const insert = getDb().prepare(
      `INSERT INTO recommendation_impressions (
         impression_id, user_id, recipe_id, scene, shown_at
       ) VALUES (
         @impression_id, @user_id, @recipe_id, @scene, @shown_at
       )`
    );

    const shown_at = nowIso();
    const tx = getDb().transaction((ids: string[]) => {
      for (const recipe_id of ids) {
        insert.run({
          impression_id: randomUUID(),
          user_id: userId.trim(),
          recipe_id,
          scene,
          shown_at,
        });
      }
    });

    tx(recipeIds);
  } catch {
    // Ignore if table not ready
  }
}

export function pruneOldImpressions(days = 30): number {
  try {
    const since = new Date();
    since.setDate(since.getDate() - days);
    const result = getDb()
      .prepare(
        `DELETE FROM recommendation_impressions
         WHERE datetime(shown_at) < datetime(?)`
      )
      .run(since.toISOString());
    return result.changes;
  } catch {
    return 0;
  }
}
