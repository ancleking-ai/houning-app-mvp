import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import { ErrorState, LoadingState } from "../components/AsyncState";
import PlazaPostCard from "../components/plaza/PlazaPostCard";
import { MpPage } from "../components/mp";
import { useSelectedRecipes } from "../hooks/useSelectedRecipes";
import { useUser } from "../context/UserContext";
import type { PlazaRecipePostsResult } from "../types/api";
import { trackEvent } from "../utils/analytics";

export default function PlazaFollowRecipePage() {
  const { recipeId } = useParams<{ recipeId: string }>();
  const navigate = useNavigate();
  const { user, loading: userLoading } = useUser();
  const { selectedRecipes, addRecipe } = useSelectedRecipes();
  const [data, setData] = useState<PlazaRecipePostsResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [listHint, setListHint] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!recipeId) return;
    setLoading(true);
    setError(null);
    try {
      const result = await api.getPlazaRecipePosts(recipeId, {
        sort: "hot",
        user_id: user?.user_id,
      });
      setData(result);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [recipeId, user?.user_id]);

  useEffect(() => {
    if (userLoading) return;
    void load();
  }, [load, userLoading]);

  useEffect(() => {
    if (!data || loading || error) return;
    trackEvent("plaza_recipe_cluster_viewed", {
      recipe_id: data.recipe_id,
      post_count: data.post_count,
    });
  }, [data, loading, error]);

  const handleFollowRecipe = () => {
    if (!data?.recipe_id || !user) {
      setError("请先登录后再跟做");
      return;
    }
    const alreadyInList = selectedRecipes.includes(data.recipe_id);
    if (!alreadyInList) {
      addRecipe(data.recipe_id, { source: "plaza_follow" });
      trackEvent("plaza_same_list_added", {
        recipe_id: data.recipe_id,
        source: "plaza_follow",
      });
    }
    setListHint(alreadyInList ? "已在你的做菜清单中" : "已加入做菜清单，可去生成购物清单");
  };

  return (
    <MpPage>
      <header className="flex items-center justify-between border-b border-gray-200 bg-white px-4 py-3">
        <button type="button" onClick={() => navigate("/plaza")} className="text-sm text-gray-600">
          ?广场
        </button>
        <h1 className="truncate px-2 text-base font-semibold text-gray-900">
          {data?.recipe_name ?? "跟做此菜"}
        </h1>
        <span className="w-8" />
      </header>

      {loading && <LoadingState text="加载跟做作品..." />}
      {!loading && error && <ErrorState message={error} onRetry={() => void load()} />}

      {!loading && !error && data && (
        <>
          <div className="border-b border-gray-100 bg-white px-4 py-4">
            <div className="flex gap-3">
              {data.recipe_image_url && (
                <img
                  src={data.recipe_image_url}
                  alt=""
                  className="h-20 w-20 shrink-0 rounded-xl object-cover bg-gray-100"
                />
              )}
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-gray-900">{data.recipe_name}</p>
                <p className="mt-1 text-sm text-gray-500">{data.post_count} 位会员晒过此</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!user}
                    onClick={handleFollowRecipe}
                    className="rounded-lg bg-pdd-red px-3 py-1.5 text-sm text-white disabled:opacity-50"
                  >
                    跟做 · 加入清单
                  </button>
                  <Link
                    to={`/recipes/${data.recipe_id}?source=plaza_follow`}
                    className="rounded-lg bg-gray-100 px-3 py-1.5 text-sm text-gray-700"
                  >
                    看菜谱
                  </Link>
                </div>
                {listHint && <p className="mt-2 text-xs text-pdd-red">{listHint}</p>}
              </div>
            </div>
          </div>

          {data.posts.length === 0 ? (
            <div className="px-4 py-16 text-center text-sm text-gray-500">暂无晒菜作品</div>
          ) : (
            <div className="pb-safe-nav">
              {data.posts.map((post) => (
                <PlazaPostCard key={post.post_id} post={post} />
              ))}
            </div>
          )}
        </>
      )}
    </MpPage>
  );
}
