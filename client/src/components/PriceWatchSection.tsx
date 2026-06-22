import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "../api/client";
import type { PriceWatch, PriceWatchSearchProduct, PriceWatchType } from "../types/api";
import { formatPriceYuan } from "../utils/price";

const WATCH_TYPE_LABEL: Record<PriceWatchType, string> = {
  price_lte: "降至 ≤",
  price_gte: "涨至 ≥",
  on_sale_enter: "进入特价",
};

const STATUS_LABEL: Record<string, string> = {
  active: "监控中",
  triggered: "已触发",
  expired: "已过期",
  cancelled: "已取消",
};

interface PriceWatchSectionProps {
  enabled: boolean;
}

export default function PriceWatchSection({ enabled }: PriceWatchSectionProps) {
  const [watches, setWatches] = useState<PriceWatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PriceWatchSearchProduct[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<PriceWatchSearchProduct | null>(null);
  const [watchType, setWatchType] = useState<PriceWatchType>("price_lte");
  const [targetPrice, setTargetPrice] = useState("");
  const [creating, setCreating] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!enabled) {
      setWatches([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api.listPriceWatches();
      setWatches(data.watches);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSearch = async () => {
    const q = query.trim();
    if (!q) return;
    setError(null);
    try {
      const data = await api.searchPriceWatchProducts(q);
      setResults(data.products);
      setSelectedProduct(data.products[0] ?? null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "搜索失败");
    }
  };

  const handleCreate = async () => {
    if (!selectedProduct) {
      setError("请先选择商品");
      return;
    }
    setCreating(true);
    setError(null);
    setMessage(null);
    try {
      const target =
        watchType === "on_sale_enter" ? null : Number(targetPrice);
      if (watchType !== "on_sale_enter" && (!Number.isFinite(target) || target! < 0)) {
        setError("请填写有效的目标价");
        setCreating(false);
        return;
      }
      await api.createPriceWatch({
        product_id: selectedProduct.product_id,
        watch_type: watchType,
        target_price: target,
      });
      setMessage(`已监控 ${selectedProduct.product_name}`);
      setQuery("");
      setResults([]);
      setSelectedProduct(null);
      setTargetPrice("");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "创建失败");
    } finally {
      setCreating(false);
    }
  };

  const handleCancel = async (watchId: string) => {
    setCancellingId(watchId);
    setError(null);
    try {
      await api.cancelPriceWatch(watchId);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "取消失败");
    } finally {
      setCancellingId(null);
    }
  };

  if (!enabled) {
    return (
      <p className="px-4 pb-4 text-sm text-wx-secondary">
        微信登录后可设置降价提醒
      </p>
    );
  }

  return (
    <div className="space-y-4 px-4 pb-4">
      {error && <p className="text-sm text-wx-red">{error}</p>}
      {message && <p className="text-sm text-pdd-red">{message}</p>}

      <div className="space-y-2">
        <div className="flex gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索商品名称"
            className="flex-1 rounded-lg border border-wx-border px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => void handleSearch()}
            className="rounded-lg bg-pdd-red px-3 py-2 text-sm text-white"
          >
            搜索
          </button>
        </div>
        {results.length > 0 && (
          <div className="space-y-2 rounded-lg border border-wx-border p-3">
            <select
              value={selectedProduct?.product_id ?? ""}
              onChange={(e) => {
                const product = results.find((item) => item.product_id === e.target.value);
                setSelectedProduct(product ?? null);
                if (product) {
                  setTargetPrice(String(product.price));
                }
              }}
              className="w-full rounded border border-wx-border px-2 py-1.5 text-sm"
            >
              {results.map((product) => (
                <option key={product.product_id} value={product.product_id}>
                  {product.product_name} · {formatPriceYuan(product.price)}
                </option>
              ))}
            </select>
            <select
              value={watchType}
              onChange={(e) => setWatchType(e.target.value as PriceWatchType)}
              className="w-full rounded border border-wx-border px-2 py-1.5 text-sm"
            >
              <option value="price_lte">价格降至 ≤ 目标价</option>
              <option value="on_sale_enter">进入特价区</option>
            </select>
            {watchType !== "on_sale_enter" && (
              <input
                type="number"
                step="0.01"
                min="0"
                value={targetPrice}
                onChange={(e) => setTargetPrice(e.target.value)}
                placeholder="目标价"
                className="w-full rounded border border-wx-border px-2 py-1.5 text-sm"
              />
            )}
            <button
              type="button"
              disabled={creating}
              onClick={() => void handleCreate()}
              className="w-full rounded-lg bg-pdd-red py-2 text-sm text-white disabled:opacity-50"
            >
              添加监控
            </button>
          </div>
        )}
      </div>

      <div>
        <p className="mb-2 text-sm font-medium text-wx-primary">
          我的监控 {loading ? "…" : `(${watches.length})`}
        </p>
        {watches.length === 0 && !loading && (
          <p className="text-sm text-wx-secondary">暂无价格监控</p>
        )}
        <ul className="space-y-2">
          {watches.map((watch) => (
            <li
              key={watch.watch_id}
              className="rounded-lg border border-wx-border px-3 py-2 text-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium text-wx-primary">{watch.product_name}</p>
                  <p className="text-xs text-wx-secondary">
                    {WATCH_TYPE_LABEL[watch.watch_type]}
                    {watch.target_price != null
                      ? formatPriceYuan(watch.target_price)
                      : ""}
                    {" · "}
                    现价 {formatPriceYuan(watch.current_price ?? watch.baseline_price)}
                  </p>
                  <p className="text-xs text-wx-secondary">
                    {STATUS_LABEL[watch.status] ?? watch.status}
                    {watch.triggered_price != null &&
                      ` · 触发价 ${formatPriceYuan(watch.triggered_price)}`}
                  </p>
                </div>
                {watch.status === "active" && (
                  <button
                    type="button"
                    disabled={cancellingId === watch.watch_id}
                    onClick={() => void handleCancel(watch.watch_id)}
                    className="shrink-0 text-xs text-wx-red"
                  >
                    取消
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
