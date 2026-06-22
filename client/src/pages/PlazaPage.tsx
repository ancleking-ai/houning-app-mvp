import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, ApiError } from "../api/client";
import { ErrorState, LoadingState } from "../components/AsyncState";
import PlazaPostCard from "../components/plaza/PlazaPostCard";
import PlazaRecipeClusterCard from "../components/plaza/PlazaRecipeClusterCard";
import { MpPage } from "../components/mp";
import { useUser } from "../context/UserContext";
import type { PlazaPost, PlazaRecipeCluster } from "../types/api";
import { trackEvent } from "../utils/analytics";

type PlazaTab = "hot" | "new" | "follow";

export default function PlazaPage() {
  const navigate = useNavigate();
  const { user, loading: userLoading } = useUser();
  const [tab, setTab] = useState<PlazaTab>("hot");
  const [posts, setPosts] = useState<PlazaPost[]>([]);
  const [clusters, setClusters] = useState<PlazaRecipeCluster[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === "follow") {
        const data = await api.getPlazaFollowAlong();
        setClusters(data.clusters);
        setPosts([]);
        setTotal(data.total);
      } else {
        const data = await api.getPlazaFeed({
          sort: tab,
          user_id: user?.user_id,
        });
        setPosts(data.posts);
        setClusters([]);
        setTotal(data.total);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [tab, user?.user_id]);

  useEffect(() => {
    if (userLoading) return;
    void load();
  }, [load, userLoading]);

  useEffect(() => {
    if (loading || error) return;
    if (tab === "follow") {
      trackEvent("plaza_follow_tab_viewed", { total });
    } else {
      trackEvent("plaza_feed_viewed", { sort: tab, total });
    }
  }, [loading, error, tab, total]);

  return (
    <MpPage>
      <header className="pdd-header">
        <div className="pdd-header-top">
          <span className="pdd-brand">广场</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate("/plaza/leaderboard")}
              className="text-sm text-wx-secondary"
            >
              榜单
            </button>
            {user && (
              <>
                <button
                  type="button"
                  onClick={() => navigate("/plaza/favorites")}
                  className="text-sm text-wx-secondary"
                >
                  收藏
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/plaza/my")}
                  className="text-sm text-wx-secondary"
                >
                  我的
                </button>
              </>
            )}
            <button
              type="button"
              disabled={!user}
              onClick={() => navigate("/plaza/publish")}
              className="rounded-full bg-pdd-red px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
            >
              晒菜
            </button>
          </div>
        </div>
      </header>

      <div className="flex gap-2 border-b border-gray-100 bg-white px-4 py-2">
        {(
          [
            ["hot", "热门"],
            ["new", "最新"],
            ["follow", "跟做"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={[
              "rounded-full px-3 py-1 text-sm",
              tab === value ? "bg-pdd-red text-white" : "bg-gray-100 text-gray-600",
            ].join(" ")}
          >
            {label}
          </button>
        ))}
        <span className="ml-auto self-center text-xs text-gray-400">
          {tab === "follow" ? `${total} 道菜` : `共 ${total} 条`}
        </span>
      </div>

      {loading && <LoadingState text="加载广场..." />}
      {!loading && error && <ErrorState message={error} onRetry={() => void load()} />}

      {!loading && !error && tab !== "follow" && posts.length === 0 && (
        <div className="px-4 py-16 text-center">
          <p className="text-sm text-wx-secondary">还没有晒菜作品</p>
          <p className="mt-1 text-xs text-wx-secondary/80">成为第一个分享拿手菜的人</p>
          {user && (
            <button
              type="button"
              onClick={() => navigate("/plaza/publish")}
              className="mt-4 rounded-lg bg-pdd-red px-4 py-2 text-sm text-white"
            >
              去晒图
            </button>
          )}
        </div>
      )}

      {!loading && !error && tab === "follow" && clusters.length === 0 && (
        <div className="px-4 py-16 text-center">
          <p className="text-sm text-wx-secondary">还没有跟做数据</p>
          <p className="mt-1 text-xs text-wx-secondary/80">晒菜时关联菜谱，这里会按菜聚合展示</p>
          {user && (
            <button
              type="button"
              onClick={() => navigate("/plaza/publish")}
              className="mt-4 rounded-lg bg-pdd-red px-4 py-2 text-sm text-white"
            >
              去晒图
            </button>
          )}
        </div>
      )}

      {!loading && !error && tab !== "follow" && posts.length > 0 && (
        <div className="pb-safe-nav">
          {posts.map((post) => (
            <PlazaPostCard key={post.post_id} post={post} />
          ))}
        </div>
      )}

      {!loading && !error && tab === "follow" && clusters.length > 0 && (
        <div className="grid grid-cols-2 gap-3 p-4 pb-safe-nav">
          {clusters.map((cluster) => (
            <PlazaRecipeClusterCard key={cluster.recipe_id} cluster={cluster} />
          ))}
        </div>
      )}
    </MpPage>
  );
}
