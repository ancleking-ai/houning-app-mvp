import type { Product, ProductGroup } from "../../types/api";
import { buildZoneTabs } from "./ZoneShortcutBar";
import PddProductFeedCard from "./PddProductFeedCard";

interface HomeFeedSectionProps {
  groups: ProductGroup[];
  allProducts: Product[];
  activeZone: string | null;
  onActiveZoneChange: (zone: string | null) => void;
  selectedIds: Set<string>;
  onToggle: (productId: string) => void;
  highlightQuery?: string;
  showChips?: boolean;
  title?: string;
}

export default function HomeFeedSection({
  groups,
  allProducts,
  activeZone,
  onActiveZoneChange,
  selectedIds,
  onToggle,
  highlightQuery = "",
  showChips = true,
  title = "猜你喜欢",
}: HomeFeedSectionProps) {
  const zoneTabs = buildZoneTabs(groups.map((group) => group.shelf_zone));

  const feedProducts =
    activeZone != null
      ? (groups.find((group) => group.shelf_zone === activeZone)?.products ?? [])
      : allProducts;

  if (feedProducts.length === 0) {
    return (
      <section className="pdd-feed">
        <h2 className="pdd-feed-title">{title}</h2>
        <p className="px-1 py-8 text-center text-wx-sm text-wx-secondary">暂无商品</p>
      </section>
    );
  }

  return (
    <section className="pdd-feed">
      <h2 className="pdd-feed-title">{title}</h2>

      {showChips && (
        <div className="pdd-feed-chips" role="tablist" aria-label="商品分类">
        <button
          type="button"
          role="tab"
          aria-selected={activeZone === null}
          onClick={() => onActiveZoneChange(null)}
          className={[
            "pdd-feed-chip",
            activeZone === null ? "pdd-feed-chip-active" : "",
          ].join(" ")}
        >
          全部
        </button>
        {zoneTabs.map((item) => (
          <button
            key={item.zone}
            type="button"
            role="tab"
            aria-selected={activeZone === item.zone}
            onClick={() => onActiveZoneChange(item.zone)}
            className={[
              "pdd-feed-chip",
              activeZone === item.zone ? "pdd-feed-chip-active" : "",
            ].join(" ")}
          >
            {item.label}
          </button>
        ))}
      </div>
      )}

      <div className="pdd-feed-grid">
        {feedProducts.map((product) => (
          <PddProductFeedCard
            key={product.product_id}
            product={product}
            selected={selectedIds.has(product.product_id)}
            onToggle={onToggle}
            highlightQuery={highlightQuery}
          />
        ))}
      </div>
    </section>
  );
}
