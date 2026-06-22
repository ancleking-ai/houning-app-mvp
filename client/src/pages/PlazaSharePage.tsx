import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import { ErrorState, LoadingState } from "../components/AsyncState";
import { MpPage } from "../components/mp";
import type { PlazaPost } from "../types/api";
import { STORE_NAME } from "../constants/brand";

export default function PlazaSharePage() {
  const { postId } = useParams<{ postId: string }>();
  const [post, setPost] = useState<PlazaPost | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!postId) return;

    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await api.getPlazaPost(postId);
        if (!cancelled) {
          setPost(data);
          const title = data.recipe_name || data.author.display_name || "晒菜作品";
          document.title = `${title} · 厚宁广场`;
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : "加载失败，请重试");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      document.title = STORE_NAME;
    };
  }, [postId]);

  if (loading) {
    return (
      <MpPage>
        <LoadingState text="加载晒菜作品..." />
      </MpPage>
    );
  }

  if (error || !post) {
    return (
      <MpPage>
        <div className="px-4 py-16 text-center">
          <ErrorState message={error ?? "作品不存在"} />
          <Link to="/plaza" className="mt-4 inline-block text-sm text-pdd-red">
            返回广场
          </Link>
        </div>
      </MpPage>
    );
  }

  const title = post.recipe_name || post.caption?.slice(0, 20) || "晒菜作品";

  return (
    <MpPage>
      <header
        className="border-b border-wx-border px-4 py-4 text-white"
        style={{ background: "linear-gradient(135deg, #ff6034, #e02e24)" }}
      >
        <p className="text-xs opacity-90">{STORE_NAME} · 跟做广场</p>
        <h1 className="mt-1 text-lg font-semibold">{title}</h1>
        <p className="mt-1 text-sm opacity-90">{post.author.display_name} 的晒菜</p>
      </header>

      <div className="bg-white px-4 py-4">
        {post.image_urls[0] && (
          <img
            src={post.image_urls[0]}
            alt=""
            className="aspect-[4/3] w-full rounded-xl bg-gray-100 object-cover"
          />
        )}
        {post.recipe_name && (
          <p className="mt-3 text-sm text-pdd-red">🍳 {post.recipe_name}</p>
        )}
        {post.caption && (
          <p className="mt-2 text-sm leading-relaxed text-gray-700">{post.caption}</p>
        )}
        <p className="mt-3 text-xs text-gray-400">
          赞 {post.like_count} · 收藏 {post.favorite_count} · 评论 {post.comment_count}
        </p>
      </div>

      <div className="space-y-3 px-4 py-6">
        <Link
          to={`/plaza/posts/${post.post_id}`}
          className="block rounded-xl bg-pdd-red py-3 text-center text-sm font-medium text-white"
        >
          在 App 内打开
        </Link>
        {post.recipe_id && (
          <Link
            to={`/recipes/${post.recipe_id}`}
            state={{ source: "plaza_share" }}
            className="block rounded-xl border border-pdd-red py-3 text-center text-sm font-medium text-pdd-red"
          >
            查看同款菜谱
          </Link>
        )}
        <p className="text-center text-xs text-gray-400">分享链接，好友可直接浏览</p>
      </div>
    </MpPage>
  );
}
