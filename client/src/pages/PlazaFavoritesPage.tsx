import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, ApiError } from "../api/client";
import { ErrorState, LoadingState } from "../components/AsyncState";
import PlazaPostCard from "../components/plaza/PlazaPostCard";
import { MpPage } from "../components/mp";
import { useUser } from "../context/UserContext";
import type { PlazaPost } from "../types/api";

export default function PlazaFavoritesPage() {
  const navigate = useNavigate();
  const { user, loading: userLoading } = useUser();
  const [posts, setPosts] = useState<PlazaPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) {
      setPosts([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api.getPlazaUserFavorites(user.user_id);
      setPosts(data.posts);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (userLoading) return;
    void load();
  }, [load, userLoading]);

  return (
    <MpPage>
      <header className="flex items-center border-b border-gray-200 bg-white px-4 py-3">
        <button type="button" onClick={() => navigate(-1)} className="text-sm text-gray-600">
          ?返回
        </button>
        <h1 className="flex-1 text-center text-base font-semibold text-gray-900">我的收藏</h1>
        <span className="w-10" />
      </header>

      {loading && <LoadingState text="加载中" />}
      {!loading && error && <ErrorState message={error} onRetry={() => void load()} />}

      {!loading && !error && posts.length === 0 && (
        <div className="px-4 py-16 text-center">
          <p className="text-sm text-gray-500">还没有收藏的作品</p>
          <Link to="/plaza" className="mt-4 inline-block text-sm text-pdd-red">
            去广场逛逛
          </Link>
        </div>
      )}

      {!loading && !error && posts.length > 0 && (
        <div className="pb-8">
          {posts.map((post) => (
            <PlazaPostCard key={post.post_id} post={post} />
          ))}
        </div>
      )}
    </MpPage>
  );
}
