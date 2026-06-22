import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AdminApiError, adminApi } from "../../api/admin";
import type {
  PlazaAdminStats,
  PlazaBadgeType,
  PlazaPost,
} from "../../types/api";

type FilterStatus = "all" | "published" | "hidden";

interface AdminPlazaPost extends PlazaPost {
  status: string;
}

const SETTLE_TYPES: { type: PlazaBadgeType; label: string }[] = [
  { type: "chef", label: "厨神（周榜）" },
  { type: "frugal", label: "勤俭持家（周榜）" },
  { type: "filial", label: "孝子贤孙（月榜）" },
];

export default function AdminPlazaPage() {
  const [filter, setFilter] = useState<FilterStatus>("all");
  const [posts, setPosts] = useState<AdminPlazaPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const [settlingType, setSettlingType] = useState<PlazaBadgeType | null>(null);
  const [stats, setStats] = useState<PlazaAdminStats | null>(null);
  const [seedingDemo, setSeedingDemo] = useState(false);

  const loadStats = useCallback(async () => {
    try {
      setStats(await adminApi.getPlazaStats());
    } catch {
      // 统计失败不阻塞主列表
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.getPlazaPosts(
        filter === "all" ? undefined : filter
      );
      setPosts(data.posts as AdminPlazaPost[]);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void load();
    void loadStats();
  }, [load, loadStats]);

  const handleHide = async (postId: string) => {
    if (!window.confirm("确定下架该作品？广场将不再展示。")) {
      return;
    }
    setActingId(postId);
    setMessage(null);
    setError(null);
    try {
      await adminApi.hidePlazaPost(postId);
      setMessage("已下架");
      await load();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "操作失败");
    } finally {
      setActingId(null);
    }
  };

  const handleRestore = async (postId: string) => {
    setActingId(postId);
    setMessage(null);
    setError(null);
    try {
      await adminApi.restorePlazaPost(postId);
      setMessage("已恢复展示");
      await load();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "操作失败");
    } finally {
      setActingId(null);
    }
  };

  const handleSettle = async (type: PlazaBadgeType) => {
    if (!window.confirm(`确定结算「${SETTLE_TYPES.find((t) => t.type === type)?.label}」？Top3 将获称号并发券。`)) {
      return;
    }
    setSettlingType(type);
    setMessage(null);
    setError(null);
    try {
      const result = await adminApi.settlePlazaLeaderboard(type);
      setMessage(`已结算 ${result.period_key}，授予 ${result.badges.length} 人称号`);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "结算失败");
    } finally {
      setSettlingType(null);
    }
  };

  const handleSeedDemo = async () => {
    setSeedingDemo(true);
    setMessage(null);
    setError(null);
    try {
      const result = await adminApi.seedPlazaDemo();
      if (result.skipped) {
        setMessage("示范晒菜已存在，未重复导入");
      } else {
        setMessage(`已导入 ${result.posts} 条示范晒菜、${result.users} 个演示账号`);
      }
      await Promise.all([load(), loadStats()]);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "导入失败");
    } finally {
      setSeedingDemo(false);
    }
  };

  return (
    <div className="space-y-6">
      {stats && (
        <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
          <h2 className="text-base font-semibold text-gray-900">广场运营概览</h2>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              { label: "展示中作品", value: stats.posts_published },
              { label: "已下架", value: stats.posts_hidden },
              { label: "总点赞", value: stats.total_likes },
              { label: "总评论", value: stats.total_comments },
              { label: "已发券", value: stats.coupons_issued },
              { label: "可用券", value: stats.coupons_active },
              { label: "已核销", value: stats.coupons_redeemed },
              { label: "收银台核销", value: stats.redemptions_pos },
              { label: "累计积分", value: stats.points_awarded_total },
            ].map((item) => (
              <div key={item.label} className="rounded-lg bg-gray-50 px-3 py-2">
                <p className="text-xs text-gray-500">{item.label}</p>
                <p className="mt-0.5 text-lg font-semibold text-gray-900">{item.value}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
        <h2 className="text-base font-semibold text-gray-900">冷启动 · 示范晒菜</h2>
        <p className="mt-1 text-xs text-gray-500">
          导入官方 + 会员示范作品，填充 Feed 与跟做 Tab（幂等，已有则跳过）
        </p>
        <button
          type="button"
          disabled={seedingDemo}
          onClick={() => void handleSeedDemo()}
          className="mt-3 rounded-lg bg-emerald-600 px-4 py-2 text-sm text-white disabled:opacity-50"
        >
          {seedingDemo ? "导入中…" : "导入示范晒菜"}
        </button>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
        <h2 className="text-base font-semibold text-gray-900">榜单结算</h2>
        <p className="mt-1 text-xs text-gray-500">每周/每月手动结算 Top3，自动授予称号并发放 App 券</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {SETTLE_TYPES.map((item) => (
            <button
              key={item.type}
              type="button"
              disabled={settlingType !== null}
              onClick={() => void handleSettle(item.type)}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm text-white disabled:opacity-50"
            >
              {settlingType === item.type ? "结算中…" : `结算 ${item.label}`}
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
        <h2 className="text-base font-semibold text-gray-900">到店核销</h2>
        <p className="mt-1 text-xs text-gray-500">
          广场券、客诉换货码已统一到核销台，避免多页切换。
        </p>
        <Link
          to="/admin/redeem"
          className="mt-3 inline-block rounded-lg bg-gray-900 px-4 py-2 text-sm text-white"
        >
          打开核销台
        </Link>
      </section>

      <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-900">广场作品审核</h2>
        <div className="flex gap-2">
          {(
            [
              ["all", "全部"],
              ["published", "展示中"],
              ["hidden", "已下架"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              className={[
                "rounded-full px-3 py-1 text-sm",
                filter === value ? "bg-emerald-600 text-white" : "bg-gray-100 text-gray-600",
              ].join(" ")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}
      {message && (
        <div className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {message}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-gray-500">加载作品...</p>
      ) : posts.length === 0 ? (
        <p className="text-sm text-gray-500">暂无作品</p>
      ) : (
        <div className="space-y-3">
          {posts.map((post) => (
            <article
              key={post.post_id}
              className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200"
            >
              <div className="flex gap-3">
                {post.image_urls[0] && (
                  <img
                    src={post.image_urls[0]}
                    alt=""
                    className="h-20 w-20 shrink-0 rounded-lg object-cover bg-gray-100"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-gray-900">{post.author.display_name}</span>
                    <span
                      className={[
                        "rounded-full px-2 py-0.5 text-xs",
                        post.status === "published"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-gray-100 text-gray-500",
                      ].join(" ")}
                    >
                      {post.status === "published" ? "展示中" : "已下架"}
                    </span>
                  </div>
                  {post.caption && (
                    <p className="mt-1 line-clamp-2 text-sm text-gray-600">{post.caption}</p>
                  )}
                  {post.recipe_name && (
                    <p className="mt-1 text-xs text-gray-400">🍳 {post.recipe_name}</p>
                  )}
                  <p className="mt-1 text-xs text-gray-400">
                    {post.post_id} · ♥ {post.like_count} ·{" "}
                    {new Date(post.created_at).toLocaleString()}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex gap-2">
                {post.status === "published" ? (
                  <button
                    type="button"
                    disabled={actingId === post.post_id}
                    onClick={() => void handleHide(post.post_id)}
                    className="text-sm text-red-600 disabled:opacity-50"
                  >
                    下架
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={actingId === post.post_id}
                    onClick={() => void handleRestore(post.post_id)}
                    className="text-sm text-emerald-600 disabled:opacity-50"
                  >
                    恢复展示
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      </section>
    </div>
  );
}
