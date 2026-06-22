import { getDb } from "../db/connection.js";
import { getUserById } from "./users.js";

/**
 * Merge anonymous (or secondary) user data into the primary WeChat user.
 * Transfers shopping lists, household membership, and notifications.
 */
export function mergeUserData(fromUserId: string, toUserId: string): void {
  if (fromUserId === toUserId) {
    return;
  }

  const fromUser = getUserById(fromUserId);
  const toUser = getUserById(toUserId);
  if (!fromUser || !toUser) {
    throw new Error("合并用户不存在");
  }

  const db = getDb();

  db.transaction(() => {
    const fromList = db
      .prepare(`SELECT recipe_ids, product_ids, purchase_completed_at FROM shopping_lists WHERE user_id = ?`)
      .get(fromUserId) as
      | { recipe_ids: string; product_ids: string; purchase_completed_at: string | null }
      | undefined;

    const toList = db
      .prepare(`SELECT recipe_ids, product_ids FROM shopping_lists WHERE user_id = ?`)
      .get(toUserId) as { recipe_ids: string; product_ids: string } | undefined;

    if (fromList) {
      const mergeIds = (existing: string, incoming: string): string => {
        const a = JSON.parse(existing || "[]") as string[];
        const b = JSON.parse(incoming || "[]") as string[];
        return JSON.stringify([...new Set([...a, ...b])]);
      };

      if (toList) {
        db.prepare(
          `UPDATE shopping_lists
           SET recipe_ids = @recipe_ids,
               product_ids = @product_ids,
               purchase_completed_at = COALESCE(@purchase_completed_at, purchase_completed_at),
               updated_at = @updated_at
           WHERE user_id = @user_id`
        ).run({
          user_id: toUserId,
          recipe_ids: mergeIds(toList.recipe_ids, fromList.recipe_ids),
          product_ids: mergeIds(toList.product_ids, fromList.product_ids),
          purchase_completed_at: fromList.purchase_completed_at,
          updated_at: new Date().toISOString(),
        });
      } else {
        db.prepare(
          `INSERT INTO shopping_lists (user_id, recipe_ids, product_ids, purchase_completed_at, updated_at)
           VALUES (@user_id, @recipe_ids, @product_ids, @purchase_completed_at, @updated_at)`
        ).run({
          user_id: toUserId,
          recipe_ids: fromList.recipe_ids,
          product_ids: fromList.product_ids,
          purchase_completed_at: fromList.purchase_completed_at,
          updated_at: new Date().toISOString(),
        });
      }

      db.prepare(`DELETE FROM shopping_lists WHERE user_id = ?`).run(fromUserId);
    }

    const fromMemberships = db
      .prepare(`SELECT household_id, role, display_name, joined_at FROM household_members WHERE user_id = ?`)
      .all(fromUserId) as {
      household_id: string;
      role: string;
      display_name: string;
      joined_at: string;
    }[];

    for (const membership of fromMemberships) {
      const existing = db
        .prepare(
          `SELECT 1 FROM household_members WHERE household_id = ? AND user_id = ?`
        )
        .get(membership.household_id, toUserId);

      if (!existing) {
        db.prepare(
          `UPDATE household_members SET user_id = @to_user_id
           WHERE household_id = @household_id AND user_id = @from_user_id`
        ).run({
          household_id: membership.household_id,
          from_user_id: fromUserId,
          to_user_id: toUserId,
        });
      } else {
        db.prepare(
          `DELETE FROM household_members
           WHERE household_id = @household_id AND user_id = @from_user_id`
        ).run({
          household_id: membership.household_id,
          from_user_id: fromUserId,
        });
      }
    }

    db.prepare(`UPDATE notifications SET user_id = ? WHERE user_id = ?`).run(
      toUserId,
      fromUserId
    );

    db.prepare(`UPDATE pos_purchases SET user_id = ? WHERE user_id = ?`).run(
      toUserId,
      fromUserId
    );

    db.prepare(`DELETE FROM auth_sessions WHERE user_id = ?`).run(fromUserId);
    db.prepare(`DELETE FROM users WHERE user_id = ?`).run(fromUserId);
  })();
}
