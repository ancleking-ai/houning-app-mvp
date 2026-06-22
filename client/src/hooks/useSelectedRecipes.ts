import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import { useUser } from "../context/UserContext";
import { trackEvent } from "../utils/analytics";
import {
  getSelectedRecipes,
  setSelectedRecipes,
} from "../utils/storage";

export function useSelectedRecipes(options?: { userId?: string; skipSync?: boolean }) {
  const { user } = useUser();
  const effectiveUserId = options?.userId ?? user?.user_id;
  const skipSync = options?.skipSync ?? false;

  const [selectedRecipes, setSelectedRecipesState] = useState<string[]>(() =>
    getSelectedRecipes()
  );
  const [syncReady, setSyncReady] = useState(false);
  const persistTimer = useRef<number | null>(null);

  useEffect(() => {
    if (skipSync || !effectiveUserId) {
      setSyncReady(true);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const saved = await api.getSavedShoppingList(effectiveUserId);
        if (!cancelled) {
          setSelectedRecipes(saved.recipe_ids);
          setSelectedRecipesState(saved.recipe_ids);
        }
      } catch {
        if (!cancelled) {
          setSelectedRecipesState(getSelectedRecipes());
        }
      } finally {
        if (!cancelled) {
          setSyncReady(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [effectiveUserId, skipSync]);

  useEffect(() => {
    const onStorage = () => setSelectedRecipesState(getSelectedRecipes());
    window.addEventListener("storage", onStorage);
    window.addEventListener("selected-recipes-updated", onStorage);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("selected-recipes-updated", onStorage);
    };
  }, []);

  const persist = useCallback(
    (next: string[]) => {
      setSelectedRecipesState(next);
      setSelectedRecipes(next);
      window.dispatchEvent(new Event("selected-recipes-updated"));

      if (skipSync || !effectiveUserId || !syncReady) {
        return;
      }

      if (persistTimer.current) {
        window.clearTimeout(persistTimer.current);
      }
      persistTimer.current = window.setTimeout(() => {
        void api.saveShoppingList(effectiveUserId, next).catch(() => {
          // keep local state; user can retry by changing list again
        });
      }, 300);
    },
    [effectiveUserId, skipSync, syncReady]
  );

  const addRecipe = useCallback(
    (recipeId: string, meta?: { source?: string }) => {
      const current = getSelectedRecipes();
      if (current.includes(recipeId)) {
        return;
      }
      const next = [...current, recipeId];
      trackEvent("recipe_added_to_list", {
        recipe_id: recipeId,
        list_size: next.length,
        source: meta?.source,
      });
      persist(next);
    },
    [persist]
  );

  const removeRecipe = useCallback(
    (recipeId: string) => {
      const next = getSelectedRecipes().filter((id) => id !== recipeId);
      trackEvent("recipe_removed_from_list", {
        recipe_id: recipeId,
        list_size: next.length,
      });
      persist(next);
    },
    [persist]
  );

  const clearRecipes = useCallback(() => {
    persist([]);
  }, [persist]);

  const replaceRecipes = useCallback(
    (recipeIds: string[]) => {
      persist(recipeIds);
    },
    [persist]
  );

  return {
    selectedRecipes,
    syncReady,
    addRecipe,
    removeRecipe,
    clearRecipes,
    replaceRecipes,
  };
}
