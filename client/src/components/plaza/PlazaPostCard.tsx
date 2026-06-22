import { Link } from "react-router-dom";
import type { PlazaPost } from "../../types/api";

export function formatPlazaRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "刚刚";
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  return `${days} 天前`;
}

export default function PlazaPostCard({ post }: { post: PlazaPost }) {
  return (
    <Link
      to={`/plaza/posts/${post.post_id}`}
      className="block border-b border-gray-100 bg-white px-4 py-3 active:bg-gray-50"
    >
      <div className="flex items-center gap-2">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-pdd-pink text-sm text-pdd-red">
          {post.author.display_name.slice(0, 1)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-gray-900">
            {post.author.display_name}
            {post.author.display_name === "厚宁小厨" && (
              <span className="ml-1.5 rounded-full bg-pdd-pink px-1.5 py-0.5 text-[10px] font-normal text-pdd-red">
                官方
              </span>
            )}
            {post.author.badge_label && (
              <span className="ml-1.5 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-normal text-amber-700">
                {post.author.badge_label}
              </span>
            )}
          </p>
          <p className="text-xs text-gray-400">{formatPlazaRelativeTime(post.created_at)}</p>
        </div>
      </div>
      {post.image_urls[0] && (
        <img
          src={post.image_urls[0]}
          alt=""
          className="mt-3 aspect-[4/3] w-full rounded-lg bg-gray-100 object-cover"
        />
      )}
      {post.recipe_name && (
        <p className="mt-2 text-xs text-pdd-red">🍳 {post.recipe_name}</p>
      )}
      {post.caption && (
        <p className="mt-1 line-clamp-2 text-sm text-gray-700">{post.caption}</p>
      )}
      <p className="mt-2 text-xs text-gray-500">
        ?{post.like_count}
        {post.liked_by_me ? " · 已赞" : ""}
        {" · "}?{post.favorite_count}
        {post.favorited_by_me ? " · 已藏" : ""}
        {" · "}💬 {post.comment_count}
      </p>
    </Link>
  );
}
