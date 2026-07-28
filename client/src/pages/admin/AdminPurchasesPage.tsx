import { Fragment, useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AdminApiError, adminApi } from "../../api/admin";
import type { AdminPurchaseListItem, AdminPurchasesListResult } from "../../types/api";
import { formatPriceYuan } from "../../utils/price";

const DAY_OPTIONS = [7, 14, 30, 90] as const;

function formatTime(value: string): string {
  return new Date(value).toLocaleString();
}

function channelLabel(purchase: AdminPurchaseListItem): string {
  if (purchase.channel === "online_delivery") {
    return "线上";
  }
  return purchase.source === "live_pos" ? "POS" : "Mock";
}

function rowKey(purchase: AdminPurchaseListItem): string {
  return `${purchase.channel}-${purchase.ref_id}`;
}

export default function AdminPurchasesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialDays = Number(searchParams.get("days")) || 7;
  const initialQuery = searchParams.get("q") ?? "";
  const initialUserId = searchParams.get("user_id") ?? "";

  const [days, setDays] = useState(
    DAY_OPTIONS.includes(initialDays as (typeof DAY_OPTIONS)[number]) ? initialDays : 7
  );
  const [searchInput, setSearchInput] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery);
  const [userIdFilter] = useState(initialUserId);
  const [offset, setOffset] = useState(0);
  const [result, setResult] = useState<AdminPurchasesListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setResult(
        await adminApi.getPurchases({
          days,
          q: query || undefined,
          user_id: userIdFilter || undefined,
          limit: 30,
          offset,
        })
      );
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [days, query, userIdFilter, offset]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (days !== 7) params.set("days", String(days));
    if (query) params.set("q", query);
    if (userIdFilter) params.set("user_id", userIdFilter);
    setSearchParams(params, { replace: true });
  }, [days, query, userIdFilter, setSearchParams]);

  const handleSearch = () => {
    setQuery(searchInput.trim());
    setOffset(0);
    setExpandedKey(null);
  };

  const totalPages = result ? Math.max(1, Math.ceil(result.total / result.limit)) : 1;
  const currentPage = result ? Math.floor(result.offset / result.limit) + 1 : 1;

  const toggleExpanded = (purchase: AdminPurchaseListItem) => {
    const key = rowKey(purchase);
    setExpandedKey((current) => (current === key ? null : key));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">全店订单</h2>
          <p className="text-sm text-gray-500">
            线上配送 + 门店收银 · 支持查看购后关怀语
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
                setExpandedKey(null);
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

      {userIdFilter && (
        <div className="rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-sm text-blue-800">
          仅显示会员 <span className="font-mono">{userIdFilter}</span>
          <Link to="/admin/purchases" className="ml-2 underline">
            查看全店
          </Link>
        </div>
      )}

      <div className="flex w-full max-w-2xl gap-2">
        <input
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSearch();
          }}
          placeholder="会员昵称/手机/卡号、商品名、订单号…"
          className="min-w-0 flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={handleSearch}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm text-white"
        >
          搜索
        </button>
        {query && (
          <button
            type="button"
            onClick={() => {
              setSearchInput("");
              setQuery("");
              setOffset(0);
              setExpandedKey(null);
            }}
            className="rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-600"
          >
            清除
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      {result && (
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="rounded-xl bg-white p-4 ring-1 ring-gray-200">
            <p className="text-sm text-gray-500">近 {result.days} 日订单</p>
            <p className="mt-1 text-2xl font-semibold text-gray-900">{result.total}</p>
          </div>
          <div className="rounded-xl bg-white p-4 ring-1 ring-gray-200">
            <p className="text-sm text-gray-500">合计金额</p>
            <p className="mt-1 text-2xl font-semibold text-gray-900">
              {formatPriceYuan(result.total_amount)}
            </p>
          </div>
          <div className="rounded-xl bg-white p-4 ring-1 ring-gray-200">
            <p className="text-sm text-gray-500">含关怀语</p>
            <p className="mt-1 text-2xl font-semibold text-amber-900">
              {result.closing_note_count}
            </p>
          </div>
          <div className="rounded-xl bg-white p-4 ring-1 ring-gray-200">
            <p className="text-sm text-gray-500">渠道</p>
            <p className="mt-1 text-sm text-gray-700">线上 + 门店</p>
          </div>
        </div>
      )}

      <section className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-gray-100 bg-gray-50 text-xs text-gray-500">
            <tr>
              <th className="px-3 py-2">时间</th>
              <th className="px-3 py-2">会员</th>
              <th className="px-3 py-2">商品</th>
              <th className="px-3 py-2">金额</th>
              <th className="px-3 py-2">渠道</th>
              <th className="px-3 py-2">关怀语</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-gray-400">
                  加载中…
                </td>
              </tr>
            )}
            {!loading && result?.purchases.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-gray-400">
                  {query ? "未找到匹配订单" : "该时段暂无订单"}
                </td>
              </tr>
            )}
            {result?.purchases.map((purchase) => {
              const key = rowKey(purchase);
              const expanded = expandedKey === key;
              return (
                <Fragment key={key}>
                  <tr
                    className={[
                      "border-b border-gray-50",
                      purchase.has_closing_note ? "cursor-pointer hover:bg-amber-50/40" : "",
                    ].join(" ")}
                    onClick={() => {
                      if (purchase.has_closing_note) {
                        toggleExpanded(purchase);
                      }
                    }}
                  >
                    <td className="px-3 py-2 text-xs text-gray-600 whitespace-nowrap">
                      {formatTime(purchase.purchased_at)}
                    </td>
                    <td className="px-3 py-2">
                      <Link
                        to={`/admin/members/${purchase.user_id}`}
                        className="font-medium text-emerald-700 hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {purchase.member_display_name}
                      </Link>
                      {purchase.pos_member_card_no && (
                        <p className="text-[11px] text-gray-400">{purchase.pos_member_card_no}</p>
                      )}
                    </td>
                    <td className="max-w-[14rem] px-3 py-2 text-xs text-gray-600">
                      <p className="line-clamp-2">{purchase.product_names.join("、")}</p>
                      <p className="font-mono text-[10px] text-gray-400">{purchase.ref_id}</p>
                      {purchase.delivery_slot_label && (
                        <p className="text-[10px] text-gray-400">{purchase.delivery_slot_label}</p>
                      )}
                    </td>
                    <td className="px-3 py-2 font-semibold text-gray-900 whitespace-nowrap">
                      {formatPriceYuan(purchase.total_amount)}
                    </td>
                    <td className="px-3 py-2 text-xs text-gray-500">{channelLabel(purchase)}</td>
                    <td className="px-3 py-2 text-xs">
                      {purchase.has_closing_note ? (
                        <button
                          type="button"
                          className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-900"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleExpanded(purchase);
                          }}
                        >
                          💌 {expanded ? "收起" : "查看"}
                        </button>
                      ) : (
                        <span className="text-gray-300">—</span>
                      )}
                    </td>
                  </tr>
                  {expanded && purchase.houning_closing_note && (
                    <tr className="border-b border-amber-100 bg-amber-50/60">
                      <td colSpan={6} className="px-4 py-3">
                        <p className="text-xs font-medium text-amber-900/80">厚宁想对您说</p>
                        <p className="mt-2 text-sm leading-relaxed text-amber-950/90">
                          {purchase.houning_closing_note.full_text}
                        </p>
                        <p className="mt-2 text-[10px] text-amber-800/60">
                          主题：{purchase.houning_closing_note.theme}
                        </p>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </section>

      {result && result.total > result.limit && (
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-gray-500">
            第 {currentPage} / {totalPages} 页 · 共 {result.total} 单
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={offset <= 0 || loading}
              onClick={() => {
                setOffset(Math.max(0, offset - result.limit));
                setExpandedKey(null);
              }}
              className="rounded-lg border border-gray-200 px-3 py-1.5 disabled:opacity-50"
            >
              上一页
            </button>
            <button
              type="button"
              disabled={offset + result.limit >= result.total || loading}
              onClick={() => {
                setOffset(offset + result.limit);
                setExpandedKey(null);
              }}
              className="rounded-lg border border-gray-200 px-3 py-1.5 disabled:opacity-50"
            >
              下一页
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
