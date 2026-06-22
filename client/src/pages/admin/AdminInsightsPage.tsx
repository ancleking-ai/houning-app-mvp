import { useCallback, useEffect, useState } from "react";
import { AdminApiError, adminApi } from "../../api/admin";
import type { AdminInsights } from "../../types/api";

const PERIOD_OPTIONS = [7, 14, 30] as const;

function HealthList({
  title,
  items,
  emptyText,
}: {
  title: string;
  items: { id: string; name: string }[];
  emptyText: string;
}) {
  return (
    <div>
      <h3 className="text-sm font-medium text-gray-900">
        {title}
        <span className="ml-2 font-normal text-gray-500">({items.length})</span>
      </h3>
      {items.length === 0 ? (
        <p className="mt-2 text-xs text-emerald-600">{emptyText}</p>
      ) : (
        <ul className="mt-2 max-h-36 space-y-1 overflow-y-auto text-xs text-gray-600">
          {items.map((item) => (
            <li key={item.id} className="flex justify-between gap-2 rounded bg-gray-50 px-2 py-1">
              <span className="truncate">{item.name}</span>
              <span className="shrink-0 font-mono text-gray-400">{item.id}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function AdminInsightsPage() {
  const [days, setDays] = useState<number>(7);
  const [insights, setInsights] = useState<AdminInsights | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setInsights(await adminApi.getInsights(days));
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void load();
  }, [load]);

  const noResultTerms =
    insights?.search_terms.filter((item) => item.no_result_count > 0) ?? [];

  if (loading) {
    return <p className="text-sm text-gray-500">加载数据洞察...</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-900">数据洞察</h2>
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

      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
        <h3 className="font-semibold text-gray-900">搜索无结果词</h3>
        <p className="mt-1 text-sm text-gray-500">
          会员在首页搜索但未找到商品的关键词，可用于补货或优化别名。
        </p>
        {noResultTerms.length === 0 ? (
          <p className="mt-3 text-sm text-gray-500">近 {days} 日暂无无结果搜索</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-gray-200 text-xs text-gray-500">
                <tr>
                  <th className="px-2 py-2">关键词</th>
                  <th className="px-2 py-2">无结果次数</th>
                  <th className="px-2 py-2">总搜索</th>
                </tr>
              </thead>
              <tbody>
                {noResultTerms.slice(0, 20).map((item) => (
                  <tr key={item.query} className="border-b border-gray-100">
                    <td className="px-2 py-2 font-medium text-gray-900">{item.query}</td>
                    <td className="px-2 py-2 text-red-600">{item.no_result_count}</td>
                    <td className="px-2 py-2 text-gray-500">{item.search_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
        <h3 className="font-semibold text-gray-900">热门菜谱浏览</h3>
        {insights && insights.top_recipes.length === 0 ? (
          <p className="mt-3 text-sm text-gray-500">近 {days} 日暂无 recipe_viewed 埋点</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {insights?.top_recipes.map((item, index) => (
              <li
                key={item.recipe_id}
                className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm"
              >
                <span className="text-gray-700">
                  <span className="mr-2 text-xs text-gray-400">#{index + 1}</span>
                  {item.recipe_name}
                  <span className="ml-2 font-mono text-xs text-gray-400">{item.recipe_id}</span>
                </span>
                <span className="font-semibold text-gray-900">{item.views}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
        <h3 className="font-semibold text-gray-900">广场跟做热门菜</h3>
        <p className="mt-1 text-sm text-gray-500">按晒菜作品数聚合，反映会员跟做热度</p>
        {insights && insights.top_plaza_recipes.length === 0 ? (
          <p className="mt-3 text-sm text-gray-500">暂无晒菜关联菜谱的数据</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {insights?.top_plaza_recipes.map((item, index) => (
              <li
                key={item.recipe_id}
                className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm"
              >
                <span className="text-gray-700">
                  <span className="mr-2 text-xs text-gray-400">#{index + 1}</span>
                  {item.recipe_name}
                  <span className="ml-2 font-mono text-xs text-gray-400">{item.recipe_id}</span>
                </span>
                <span className="shrink-0 text-right text-xs text-gray-600">
                  <span className="block font-semibold text-gray-900">{item.post_count} 晒</span>
                  <span>♥ {item.total_likes}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
        <h3 className="font-semibold text-gray-900">目录健康检查</h3>
        <p className="mt-1 text-sm text-gray-500">当前库内数据完整性快照（各最多 30 条）</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <HealthList
            title="未被菜谱引用的商品"
            items={insights?.catalog.products_without_recipe ?? []}
            emptyText="全部商品已被菜谱引用"
          />
          <HealthList
            title="无食材的菜谱"
            items={insights?.catalog.recipes_without_ingredients ?? []}
            emptyText="全部菜谱已配置食材"
          />
          <HealthList
            title="缺实拍图的商品"
            items={insights?.catalog.products_missing_photo ?? []}
            emptyText="商品均有实拍或占位图"
          />
          <HealthList
            title="缺封面的菜谱"
            items={insights?.catalog.recipes_missing_photo ?? []}
            emptyText="菜谱均有封面或占位图"
          />
        </div>
      </section>
    </div>
  );
}
