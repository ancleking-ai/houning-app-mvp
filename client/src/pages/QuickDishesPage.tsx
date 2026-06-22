import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import { ErrorState, RecipeListSkeleton } from "../components/AsyncState";
import MpNavBar, { MpPage } from "../components/mp";
import RecipeCard from "../components/RecipeCard";
import type { RecipeSummary } from "../types/api";

export default function QuickDishesPage() {
  const [recipes, setRecipes] = useState<RecipeSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getRecipes("快手菜");
      setRecipes(data.recipes);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败，请重试");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <MpPage>
      <MpNavBar title="快手菜" subtitle="预制菜、半成品，省时省力" showBack />

      {loading && <RecipeListSkeleton count={3} />}
      {!loading && error && (
        <ErrorState message="加载失败，请重试" onRetry={() => void load()} />
      )}
      {!loading && !error && (
        <>
          {recipes.length === 0 ? (
            <p className="px-4 py-8 text-center text-wx-sm text-wx-secondary">暂无快手菜</p>
          ) : (
            <div className="pdd-recipe-grid">
              {recipes.map((recipe) => (
                <RecipeCard
                  key={recipe.recipe_id}
                  recipe={recipe}
                  source="quick_dishes"
                  variant="grid"
                />
              ))}
            </div>
          )}
        </>
      )}
    </MpPage>
  );
}
