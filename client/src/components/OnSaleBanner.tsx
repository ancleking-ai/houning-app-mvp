import type { InventoryStatus } from "../types/api";
import { formatProductUnitPrice } from "../utils/price";

export function formatSyncTime(iso: string): string {
  if (!iso) {
    return "尚未同步";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "尚未同步";
  }
  return date.toLocaleString("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface OnSaleBannerProps {
  status: InventoryStatus | null;
  refreshing?: boolean;
  onRefresh?: () => void;
}

export default function OnSaleBanner({
  status,
  refreshing = false,
  onRefresh,
}: OnSaleBannerProps) {
  if (!status || status.on_sale_count === 0) {
    return null;
  }

  return (
    <section className="mp-panel px-4 py-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-wx-sm font-medium text-wx-red">今日特价</h2>
          <p className="text-wx-xs text-wx-secondary">更新：</p>
        </div>
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="text-wx-xs text-pdd-red disabled:opacity-60"
          >
            {refreshing ? "刷新" : "刷新"}
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {status.on_sale_products.map((product) => (
          <span key={product.product_id} className="mp-tag mp-tag-red">
            {product.product_name}{" "}
            {formatProductUnitPrice(product.price, product.unit)}
          </span>
        ))}
      </div>
    </section>
  );
}
