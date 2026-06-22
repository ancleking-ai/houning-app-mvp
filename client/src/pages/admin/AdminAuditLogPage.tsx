import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AdminApiError, adminApi } from "../../api/admin";
import type { AdminAuditLogEntry, AdminAuditLogsListResult } from "../../types/api";

const DAY_OPTIONS = [7, 14, 30, 90] as const;

const ACTION_LABELS: Record<string, string> = {
  "complaint.approve": "客诉批准",
  "complaint.reject": "客诉驳回",
  "complaint.revoke_code": "客诉换货码作废",
  "complaint.redeem": "客诉换货码核销",
  "coupon.issue": "发券",
  "coupon.revoke": "作废优惠券",
  "coupon.redeem": "核销优惠券",
  "product.create": "创建商品",
  "product.update": "更新商品",
  "product.delete": "删除商品",
  "product.image_upload": "上传商品图",
  "recipe.create": "创建菜谱",
  "recipe.update": "更新菜谱",
  "recipe.delete": "删除菜谱",
  "recipe.ingredients_update": "更新菜谱食材",
  "recipe.image_upload": "上传菜谱图",
  "import.products": "导入商品",
  "import.recipes": "导入菜谱",
  "import.recipe_ingredients": "导入菜谱食材",
  "inventory.sync": "同步库存",
  "plaza.post_hide": "下架帖子",
  "plaza.post_restore": "恢复帖子",
  "plaza.leaderboard_settle": "榜单结算",
  "plaza.seed_demo": "导入示范内容",
  "assistant.human_reply": "人工回复",
  "agent_team.chat": "AI 对话",
};

function formatTime(value: string): string {
  return new Date(value).toLocaleString();
}

function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

function targetLink(entry: AdminAuditLogEntry): { to: string; label: string } | null {
  if (!entry.target_id) return null;
  switch (entry.target_type) {
    case "complaint_ticket":
      return { to: `/admin/complaints`, label: entry.target_id };
    case "chat_session":
      return {
        to: `/admin/assistant/sessions/${encodeURIComponent(entry.target_id)}`,
        label: entry.target_id,
      };
    case "coupon":
      return { to: `/admin/coupons?q=${encodeURIComponent(entry.target_id)}`, label: entry.target_id };
    case "product":
      return { to: `/admin/products`, label: entry.target_id };
    case "recipe":
      return { to: `/admin/recipes`, label: entry.target_id };
    case "plaza_post":
      return { to: `/admin/plaza`, label: entry.target_id };
    case "agent":
      return { to: `/admin/agents`, label: entry.target_id };
    default:
      return null;
  }
}

export default function AdminAuditLogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialDays = Number(searchParams.get("days")) || 7;
  const initialQuery = searchParams.get("q") ?? "";
  const initialAction = searchParams.get("action") ?? "";

  const [days, setDays] = useState(
    DAY_OPTIONS.includes(initialDays as (typeof DAY_OPTIONS)[number]) ? initialDays : 7
  );
  const [searchInput, setSearchInput] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery);
  const [actionFilter, setActionFilter] = useState(initialAction);
  const [offset, setOffset] = useState(0);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [result, setResult] = useState<AdminAuditLogsListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setResult(
        await adminApi.getAuditLogs({
          days,
          q: query || undefined,
          action: actionFilter || undefined,
          limit: 50,
          offset,
        })
      );
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [days, query, actionFilter, offset]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (days !== 7) params.set("days", String(days));
    if (query) params.set("q", query);
    if (actionFilter) params.set("action", actionFilter);
    setSearchParams(params, { replace: true });
  }, [days, query, actionFilter, setSearchParams]);

  const handleSearch = () => {
    setQuery(searchInput.trim());
    setOffset(0);
  };

  const totalPages = result ? Math.max(1, Math.ceil(result.total / result.limit)) : 1;
  const currentPage = result ? Math.floor(result.offset / result.limit) + 1 : 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">操作审计</h2>
          <p className="text-sm text-gray-500">
            店长台写操作留痕 · 批准、发券、导入、核销等
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {DAY_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => {
                setDays(option);
                setOffset(0);
              }}
              className={[
                "rounded-full px-3 py-1 text-sm",
                days === option ? "bg-emerald-600 text-white" : "bg-gray-100 text-gray-600",
              ].join(" ")}
            >
              {option} 天
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setOffset(0);
          }}
          className="rounded-lg border border-gray-200 px-3 py-2 text-sm"
        >
          <option value="">全部操作</option>
          {(result?.actions ?? []).map((action) => (
            <option key={action} value={action}>
              {actionLabel(action)}
            </option>
          ))}
        </select>
        <input
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSearch();
          }}
          placeholder="搜索摘要、目标 ID、操作类型…"
          className="min-w-[200px] flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={handleSearch}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm text-white"
        >
          搜索
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading && !result ? (
        <p className="text-sm text-gray-500">加载中…</p>
      ) : result && result.logs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-200 bg-white px-4 py-10 text-center text-sm text-gray-500">
          该时间范围内暂无审计记录
        </div>
      ) : (
        result && (
          <>
            <p className="text-xs text-gray-500">
              共 {result.total} 条 · 自 {formatTime(result.since)} 起
            </p>
            <ul className="space-y-2">
              {result.logs.map((entry) => {
                const link = targetLink(entry);
                const expanded = expandedId === entry.log_id;
                return (
                  <li
                    key={entry.log_id}
                    className="rounded-xl border border-gray-200 bg-white px-4 py-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
                            {actionLabel(entry.action)}
                          </span>
                          <span className="text-xs text-gray-400">{entry.actor_id}</span>
                        </div>
                        <p className="mt-1 text-sm text-gray-900">{entry.summary}</p>
                        {link && (
                          <Link
                            to={link.to}
                            className="mt-1 inline-block text-xs text-emerald-600 underline"
                          >
                            {link.label}
                          </Link>
                        )}
                        {!link && entry.target_id && (
                          <p className="mt-1 font-mono text-xs text-gray-500">{entry.target_id}</p>
                        )}
                      </div>
                      <time className="shrink-0 text-xs text-gray-400">
                        {formatTime(entry.created_at)}
                      </time>
                    </div>
                    {entry.detail && Object.keys(entry.detail).length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedId(expanded ? null : entry.log_id)
                        }
                        className="mt-2 text-xs text-gray-500 underline"
                      >
                        {expanded ? "收起详情" : "查看详情"}
                      </button>
                    )}
                    {expanded && entry.detail && (
                      <pre className="mt-2 overflow-x-auto rounded-lg bg-gray-50 p-2 text-xs text-gray-700">
                        {JSON.stringify(entry.detail, null, 2)}
                      </pre>
                    )}
                  </li>
                );
              })}
            </ul>

            {totalPages > 1 && (
              <div className="flex items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  disabled={offset <= 0}
                  onClick={() => setOffset(Math.max(0, offset - result.limit))}
                  className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm disabled:opacity-40"
                >
                  上一页
                </button>
                <span className="text-sm text-gray-500">
                  {currentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={offset + result.limit >= result.total}
                  onClick={() => setOffset(offset + result.limit)}
                  className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm disabled:opacity-40"
                >
                  下一页
                </button>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}
