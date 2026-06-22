import { useCallback, useEffect, useMemo, useState } from "react";
import { AdminApiError, adminApi } from "../../api/admin";
import AdminAgentBriefingCard from "../../components/admin/AdminAgentBriefingCard";
import type { AnalyticsSummary, InventoryStatus } from "../../types/api";

const PERIOD_OPTIONS = [7, 14, 30] as const;

const FUNNEL_LABELS: [string, keyof AnalyticsSummary["funnel"]][] = [
  ["选菜谱浏览", "recipe_browse_views"],
  ["加入清单", "recipe_added_to_list"],
  ["生成清单", "shopping_list_generated"],
  ["按清单选购", "shopping_list_to_store"],
  ["完成采购", "purchase_completed"],
];

const PLAZA_FUNNEL_LABELS: [string, keyof AnalyticsSummary["plaza_funnel"]][] = [
  ["广场浏览", "feed_views"],
  ["跟做 Tab", "follow_tab_views"],
  ["作品详情", "post_views"],
  ["互动（赞/藏/评）", "interactions"],
  ["同款清单", "same_list_added"],
  ["晒菜分享", "shared"],
];

function pct(current: number, previous: number): string {
  if (previous <= 0) {
    return "—";
  }
  return `${Math.round((current / previous) * 100)}%`;
}

export default function AdminDashboardPage() {
  const [days, setDays] = useState<number>(7);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [inventory, setInventory] = useState<InventoryStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.getDashboard(days);
      setAnalytics(data.analytics);
      setInventory(data.inventory);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void load();
  }, [load]);

  const maxDailyEvents = useMemo(
    () => Math.max(1, ...(analytics?.daily.map((item) => item.events) ?? [1])),
    [analytics]
  );

  const handleSync = async () => {
    setSyncing(true);
    setMessage(null);
    setError(null);
    try {
      const result = await adminApi.syncInventory();
      setInventory(result);
      setMessage(`已同步 ${result.on_sale_count} 个特价商品`);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "同步失败");
    } finally {
      setSyncing(false);
    }
  };

  if (loading) {
    return <p className="text-sm text-gray-500">加载中...</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-900">运营概览</h2>
        <div className="flex gap-2">
          {PERIOD_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setDays(option)}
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

      {error && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}
      {message && (
        <div className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {message}
        </div>
      )}

      <AdminAgentBriefingCard />

      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-gray-900">特价 / 库存同步</h2>
            <p className="mt-1 text-sm text-gray-500">
              模拟 POS 同步；定时任务会覆盖手工特价（默认 1 小时）
            </p>
            {inventory && (
              <p className="mt-2 text-sm text-gray-600">
                当前特价 {inventory.on_sale_count} 个
                {inventory.synced_at && ` · 上次 ${new Date(inventory.synced_at).toLocaleString()}`}
              </p>
            )}
          </div>
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleSync()}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {syncing ? "同步中..." : "立即同步特价"}
          </button>
        </div>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
        <h2 className="font-semibold text-gray-900">近 {days} 日会员转化</h2>
        {!analytics ? (
          <p className="mt-3 text-sm text-gray-500">暂无数据</p>
        ) : (
          <div className="mt-3 space-y-2">
            {FUNNEL_LABELS.map(([label, key], index) => {
              const value = analytics.funnel[key];
              const prevKey = index > 0 ? FUNNEL_LABELS[index - 1][1] : null;
              const prevValue = prevKey ? analytics.funnel[prevKey] : null;
              return (
                <div
                  key={key}
                  className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm"
                >
                  <span className="text-gray-600">
                    {label}
                    {prevValue !== null && (
                      <span className="ml-2 text-xs text-gray-400">
                        转化 {pct(value, prevValue)}
                      </span>
                    )}
                  </span>
                  <span className="font-semibold text-gray-900">{value}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
        <h2 className="font-semibold text-gray-900">近 {days} 日广场转化</h2>
        {!analytics?.plaza_funnel ? (
          <p className="mt-3 text-sm text-gray-500">暂无数据</p>
        ) : (
          <div className="mt-3 space-y-2">
            {PLAZA_FUNNEL_LABELS.map(([label, key], index) => {
              const value = analytics.plaza_funnel[key];
              const prevKey = index > 0 ? PLAZA_FUNNEL_LABELS[index - 1][1] : null;
              const prevValue = prevKey ? analytics.plaza_funnel[prevKey] : null;
              return (
                <div
                  key={key}
                  className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm"
                >
                  <span className="text-gray-600">
                    {label}
                    {prevValue !== null && (
                      <span className="ml-2 text-xs text-gray-400">
                        转化 {pct(value, prevValue)}
                      </span>
                    )}
                  </span>
                  <span className="font-semibold text-gray-900">{value}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {analytics && analytics.daily.length > 0 && (
        <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
          <h2 className="font-semibold text-gray-900">每日事件量</h2>
          <div className="mt-4 flex items-end gap-1 overflow-x-auto pb-1">
            {analytics.daily.map((item) => (
              <div key={item.date} className="flex min-w-[2rem] flex-col items-center gap-1">
                <span className="text-[10px] text-gray-500">{item.events}</span>
                <div
                  className="w-6 rounded-t bg-emerald-500"
                  style={{ height: `${Math.max(8, (item.events / maxDailyEvents) * 96)}px` }}
                  title={`${item.date}: ${item.events}`}
                />
                <span className="text-[9px] text-gray-400">{item.date.slice(5)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
        <h2 className="font-semibold text-gray-900">事件总量</h2>
        {analytics && (
          <ul className="mt-3 space-y-1 text-sm text-gray-600">
            {Object.entries(analytics.totals).map(([key, value]) => (
              <li key={key} className="flex justify-between">
                <span>{key}</span>
                <span>{value}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
