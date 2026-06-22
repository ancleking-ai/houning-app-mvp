import { useCallback, useEffect, useState } from "react";
import { AdminApiError, adminApi } from "../../api/admin";
import type { PriceInsights } from "../../types/api";

const PERIOD_OPTIONS = [7, 14, 30] as const;

export default function AdminPriceInsightsPage() {
  const [days, setDays] = useState<number>(7);
  const [insights, setInsights] = useState<PriceInsights | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setInsights(await adminApi.getPriceInsights(days));
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void load();
  }, [load]);

  const maxDaily = Math.max(1, ...(insights?.price_events.daily.map((d) => d.count) ?? [1]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">价格洞察</h2>
          <p className="text-xs text-gray-500">变价事件、监控排行与近期调价</p>
        </div>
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

      {loading && <p className="text-sm text-gray-500">加载中…</p>}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
          <button type="button" className="ml-2 underline" onClick={() => void load()}>
            重试
          </button>
        </div>
      )}

      {insights && !loading && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-gray-200 bg-white p-4">
              <p className="text-xs text-gray-500">变价事件</p>
              <p className="mt-1 text-2xl font-semibold text-gray-900">
                {insights.price_events.total}
              </p>
              <p className="text-xs text-gray-400">近 {insights.period_days} 天</p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-4">
              <p className="text-xs text-gray-500">活跃监控</p>
              <p className="mt-1 text-2xl font-semibold text-gray-900">
                {insights.watches.active_watches}
              </p>
              <p className="text-xs text-gray-400">今日触发 {insights.watches.triggered_today}</p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-4">
              <p className="text-xs text-gray-500">变价来源</p>
              <ul className="mt-2 space-y-1 text-xs text-gray-600">
                {insights.price_events.by_source.map((row) => (
                  <li key={row.source} className="flex justify-between">
                    <span>{row.source}</span>
                    <span>{row.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <h3 className="text-sm font-medium text-gray-900">每日变价</h3>
            {insights.price_events.daily.length === 0 ? (
              <p className="mt-2 text-xs text-gray-500">暂无数据</p>
            ) : (
              <div className="mt-4 flex items-end gap-2" style={{ minHeight: 120 }}>
                {insights.price_events.daily.map((row) => (
                  <div key={row.date} className="flex flex-1 flex-col items-center gap-1">
                    <div
                      className="w-full rounded-t bg-emerald-500/80"
                      style={{ height: `${(row.count / maxDaily) * 96}px`, minHeight: 4 }}
                      title={`${row.count} 次，均变动 ¥${row.avg_delta.toFixed(2)}`}
                    />
                    <span className="text-[10px] text-gray-400">{row.date.slice(5)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <h3 className="text-sm font-medium text-gray-900">监控 TOP 商品</h3>
            <ul className="mt-3 space-y-2">
              {insights.watches.top_products.map((row) => (
                <li
                  key={row.product_id}
                  className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm"
                >
                  <span className="truncate text-gray-800">{row.product_name}</span>
                  <span className="shrink-0 text-emerald-700">{row.count} 人监控</span>
                </li>
              ))}
              {insights.watches.top_products.length === 0 && (
                <li className="text-xs text-gray-500">暂无活跃监控</li>
              )}
            </ul>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <h3 className="text-sm font-medium text-gray-900">近期变价</h3>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-gray-500">
                    <th className="pb-2 pr-3">商品</th>
                    <th className="pb-2 pr-3">原价</th>
                    <th className="pb-2 pr-3">新价</th>
                    <th className="pb-2 pr-3">来源</th>
                    <th className="pb-2">时间</th>
                  </tr>
                </thead>
                <tbody>
                  {insights.recent_events.map((event) => (
                    <tr key={event.event_id} className="border-t border-gray-100 text-gray-700">
                      <td className="py-2 pr-3">{event.product_name}</td>
                      <td className="py-2 pr-3">¥{event.old_price.toFixed(2)}</td>
                      <td className="py-2 pr-3">¥{event.new_price.toFixed(2)}</td>
                      <td className="py-2 pr-3">
                        {event.source}
                        {event.silent && (
                          <span className="ml-1 rounded bg-gray-200 px-1 text-[10px]">静默</span>
                        )}
                      </td>
                      <td className="py-2">{event.created_at.slice(0, 16).replace("T", " ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
