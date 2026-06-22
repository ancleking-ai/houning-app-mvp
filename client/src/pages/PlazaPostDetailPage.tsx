import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import { ErrorState, LoadingState } from "../components/AsyncState";
import { MpPage } from "../components/mp";
import { useUser } from "../context/UserContext";
import { useSelectedRecipes } from "../hooks/useSelectedRecipes";
import type { MemberCoupon, PlazaComment, PlazaPost } from "../types/api";
import { PLAZA_COMMENT_QUICK_TAGS } from "../types/api";
import { trackEvent } from "../utils/analytics";
import { sharePlazaPost } from "../utils/plazaShare";

export default function PlazaPostDetailPage() {
  const { postId } = useParams<{ postId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const issuedCoupon = (location.state as { issuedCoupon?: MemberCoupon } | null)?.issuedCoupon;
  const { user } = useUser();
  const { addRecipe, selectedRecipes } = useSelectedRecipes();
  const [post, setPost] = useState<PlazaPost | null>(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareHint, setShareHint] = useState<string | null>(null);
  const [listHint, setListHint] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");
  const [quickTag, setQuickTag] = useState<string | null>(null);
  const [submittingComment, setSubmittingComment] = useState(false);

  const load = useCallback(async () => {
    if (!postId) return;
    setLoading(true);
    setError(null);
    try {
      setPost(await api.getPlazaPost(postId, user?.user_id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [postId, user?.user_id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!post) return;
    trackEvent("plaza_post_viewed", {
      post_id: post.post_id,
      recipe_id: post.recipe_id,
      author_id: post.user_id,
    });
  }, [post?.post_id]);

  const handleLike = async () => {
    if (!post || !user) {
      setError("请先完成登录后再点赞");
      return;
    }
    setActing(true);
    setError(null);
    try {
      const result = await api.togglePlazaPostLike(post.post_id, user.user_id);
      setPost({ ...post, liked_by_me: result.liked, like_count: result.like_count });
      if (result.liked) {
        trackEvent("plaza_post_liked", {
          post_id: post.post_id,
          recipe_id: post.recipe_id,
        });
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "操作失败");
    } finally {
      setActing(false);
    }
  };

  const handleFavorite = async () => {
    if (!post || !user) {
      setError("请先完成登录后再收藏");
      return;
    }
    setActing(true);
    setError(null);
    try {
      const result = await api.togglePlazaPostFavorite(post.post_id, user.user_id);
      setPost({
        ...post,
        favorited_by_me: result.favorited,
        favorite_count: result.favorite_count,
      });
      if (result.favorited) {
        trackEvent("plaza_post_favorited", {
          post_id: post.post_id,
          recipe_id: post.recipe_id,
        });
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "操作失败");
    } finally {
      setActing(false);
    }
  };

  const handleComment = async () => {
    if (!post || !user) {
      setError("请先登录后再评论");
      return;
    }
    const content = commentText.trim();
    if (!content) {
      setError("请输入评论内容");
      return;
    }
    setSubmittingComment(true);
    setError(null);
    try {
      const comment = await api.addPlazaComment(post.post_id, user.user_id, {
        content,
        quick_tag: quickTag,
      });
      setPost({
        ...post,
        comments: [...(post.comments ?? []), comment],
        comment_count: post.comment_count + 1,
      });
      setCommentText("");
      setQuickTag(null);
      trackEvent("plaza_post_commented", {
        post_id: post.post_id,
        recipe_id: post.recipe_id,
        quick_tag: quickTag,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "评论失败");
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleShare = async () => {
    if (!post) return;
    setShareHint(null);
    const title = post.recipe_name || post.author.display_name || "晒菜作品";
    const result = await sharePlazaPost(post.post_id, title);
    if (result === "shared") {
      setShareHint("已唤起分享");
      trackEvent("plaza_post_shared", { post_id: post.post_id, method: "native" });
    } else if (result === "copied") {
      setShareHint("链接已复制，可粘贴到微信分享");
      trackEvent("plaza_post_shared", { post_id: post.post_id, method: "clipboard" });
    }
  };

  const handleAddSameList = () => {
    if (!post?.recipe_id || !user) {
      setError("请先登录，且作品需关联菜谱");
      return;
    }
    const alreadyInList = selectedRecipes.includes(post.recipe_id);
    if (!alreadyInList) {
      addRecipe(post.recipe_id, { source: "plaza_post" });
      trackEvent("plaza_same_list_added", {
        post_id: post.post_id,
        recipe_id: post.recipe_id,
      });
    }
    setListHint(alreadyInList ? "已在你的做菜清单中" : "已加入做菜清单");
  };

  const handleGoShoppingList = () => {
    if (!post?.recipe_id) return;
    handleAddSameList();
    navigate("/shopping-list");
  };

  if (loading) {
    return (
      <MpPage>
        <LoadingState text="加载作品..." />
      </MpPage>
    );
  }

  if (error && !post) {
    return (
      <MpPage>
        <ErrorState message={error} onRetry={() => void load()} />
      </MpPage>
    );
  }

  if (!post) {
    return null;
  }

  const comments = post.comments ?? [];

  return (
    <MpPage>
      <header className="flex items-center border-b border-gray-200 bg-white px-4 py-3">
        <button type="button" onClick={() => navigate("/plaza")} className="text-sm text-gray-600">
          ← 广场
        </button>
      </header>

      {issuedCoupon && (
        <div className="border-b border-pdd-pink bg-pdd-pink px-4 py-3">
          <p className="text-sm font-medium text-pdd-red">🎉 恭喜获得首晒券！</p>
          <p className="mt-1 text-xs text-pdd-red">
            满{issuedCoupon.min_spend_yuan}减{issuedCoupon.discount_yuan} · 券码{" "}
            <span className="font-mono font-semibold">{issuedCoupon.code}</span>
          </p>
          <button
            type="button"
            onClick={() => navigate("/plaza/coupons")}
            className="mt-2 text-xs text-pdd-red underline"
          >
            查看我的券包
          </button>
        </div>
      )}

      <div className="bg-white px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-pdd-pink text-pdd-red">
            {post.author.display_name.slice(0, 1)}
          </div>
          <div>
            <p className="font-medium text-gray-900">
              {post.author.display_name}
              {post.author.badge_label && (
                <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-700">
                  {post.author.badge_label}
                </span>
              )}
            </p>
            <p className="text-xs text-gray-400">
              {new Date(post.created_at).toLocaleString()}
            </p>
          </div>
        </div>

        <div className="mt-3 space-y-2">
          {post.image_urls.map((url) => (
            <img
              key={url}
              src={url}
              alt=""
              className="w-full rounded-lg bg-gray-100 object-cover"
            />
          ))}
        </div>

        {post.recipe_name && post.recipe_id && (
          <div className="mt-3 space-y-2">
            <Link
              to={`/recipes/${post.recipe_id}?source=plaza_post`}
              className="inline-block text-sm text-pdd-red"
            >
              🍳 关联菜谱：{post.recipe_name}
            </Link>
            {user && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleAddSameList}
                  className="rounded-lg bg-pdd-red px-3 py-2 text-sm text-white"
                >
                  加入同款清单
                </button>
                <button
                  type="button"
                  onClick={handleGoShoppingList}
                  className="rounded-lg border border-pdd-red px-3 py-2 text-sm text-pdd-red"
                >
                  按同款去选购
                </button>
              </div>
            )}
            {listHint && <p className="text-xs text-pdd-red">{listHint}</p>}
          </div>
        )}

        {post.caption && <p className="mt-3 text-sm text-gray-800">{post.caption}</p>}

        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={acting || !user}
            onClick={() => void handleLike()}
            className={[
              "rounded-full px-4 py-2 text-sm",
              post.liked_by_me ? "bg-red-50 text-red-600" : "bg-gray-100 text-gray-700",
            ].join(" ")}
          >
            {post.liked_by_me ? "❤️ 已赞" : "👍 点赞"} {post.like_count}
          </button>
          <button
            type="button"
            disabled={acting || !user}
            onClick={() => void handleFavorite()}
            className={[
              "rounded-full px-4 py-2 text-sm",
              post.favorited_by_me ? "bg-amber-50 text-amber-700" : "bg-gray-100 text-gray-700",
            ].join(" ")}
          >
            {post.favorited_by_me ? "⭐ 已藏" : "收藏"} {post.favorite_count}
          </button>
          <button
            type="button"
            onClick={() => void handleShare()}
            className="rounded-full bg-gray-100 px-4 py-2 text-sm text-gray-700"
          >
            分享
          </button>
        </div>
        {shareHint && <p className="mt-2 text-xs text-gray-500">{shareHint}</p>}
      </div>

      <section className="mt-2 border-t border-gray-100 bg-white px-4 py-4">
        <h2 className="text-sm font-medium text-gray-900">评论 ({post.comment_count})</h2>

        {comments.length === 0 ? (
          <p className="mt-2 text-xs text-gray-500">还没有评论，来抢沙发</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {comments.map((comment: PlazaComment) => (
              <li key={comment.comment_id} className="rounded-lg bg-gray-50 px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-gray-800">
                    {comment.author.display_name}
                  </span>
                  {comment.quick_tag && (
                    <span className="shrink-0 rounded-full bg-pdd-pink px-2 py-0.5 text-[10px] text-pdd-red">
                      {comment.quick_tag}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-gray-700">{comment.content}</p>
                <p className="mt-1 text-[10px] text-gray-400">
                  {new Date(comment.created_at).toLocaleString()}
                </p>
              </li>
            ))}
          </ul>
        )}

        {user && (
          <div className="mt-4 border-t border-gray-100 pt-4">
            <div className="flex flex-wrap gap-2">
              {PLAZA_COMMENT_QUICK_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setQuickTag(quickTag === tag ? null : tag)}
                  className={[
                    "rounded-full px-2 py-1 text-xs",
                    quickTag === tag
                      ? "bg-pdd-red text-white"
                      : "bg-gray-100 text-gray-600",
                  ].join(" ")}
                >
                  {tag}
                </button>
              ))}
            </div>
            <textarea
              value={commentText}
              onChange={(event) => setCommentText(event.target.value)}
              maxLength={100}
              rows={2}
              placeholder="说点什么…"
              className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
            <button
              type="button"
              disabled={submittingComment || !commentText.trim()}
              onClick={() => void handleComment()}
              className="mt-2 rounded-lg bg-pdd-red px-4 py-2 text-sm text-white disabled:opacity-50"
            >
              {submittingComment ? "发送中…" : "发送评论"}
            </button>
          </div>
        )}
      </section>
    </MpPage>
  );
}
