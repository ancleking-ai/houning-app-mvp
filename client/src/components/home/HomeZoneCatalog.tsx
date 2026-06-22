import type { ProductGroup } from "../../types/api";
import { ProductGridCard, ProductPreviewCard } from "../ProductCard";
import { getProductVisual } from "../../utils/productVisual";

interface ProductShelfSectionProps {
  group: ProductGroup;
  selectedIds: Set<string>;
  onToggle: (productId: string) => void;
  onViewAll: () => void;
  previewCount?: number;
  highlightQuery?: string;
  expanded?: boolean;
}

export function ProductShelfSection({
  group,
  selectedIds,
  onToggle,
  onViewAll,
  previewCount = 6,
  highlightQuery = "",
  expanded = false,
}: ProductShelfSectionProps) {
  const visual = getProductVisual(group.shelf_zone, null);
  const previewProducts = group.products.slice(0, previewCount);

  return (
    <section
      id={`shelf-${encodeURIComponent(group.shelf_zone)}`}
      className="home-shelf scroll-mt-28"
    >
      {expanded ? (
        <div className="home-shelf-header">
          <span className="home-shelf-icon" aria-hidden>
            {visual.emoji}
          </span>
          <div className="min-w-0 flex-1 text-left">
            <h2 className="home-shelf-title">{group.shelf_zone}</h2>
            <p className="home-shelf-count">{group.products.length} 件在</p>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={onViewAll}
          className="home-shelf-header home-shelf-header-btn"
        >
          <span className="home-shelf-icon" aria-hidden>
            {visual.emoji}
          </span>
          <div className="min-w-0 flex-1 text-left">
            <h2 className="home-shelf-title">{group.shelf_zone}</h2>
            <p className="home-shelf-count">{group.products.length} 件在</p>
          </div>
          <span className="home-shelf-enter">进入 </span>
        </button>
      )}

      {!expanded && (
        <div className="home-shelf-preview-wrap">
          <div className="home-shelf-preview-scroll">
            {previewProducts.map((product) => (
              <ProductPreviewCard
                key={product.product_id}
                product={product}
                selected={selectedIds.has(product.product_id)}
                onToggle={onToggle}
                highlightQuery={highlightQuery}
              />
            ))}
            {group.products.length > previewCount && (
              <button
                type="button"
                onClick={onViewAll}
                className="home-preview-more"
              >
                <span className="home-preview-more-icon" aria-hidden>
                  ›
                </span>
                <span className="home-preview-more-text">查看全部</span>
                <span className="home-preview-more-count">{group.products.length} </span>
              </button>
            )}
          </div>
        </div>
      )}

      {expanded && (
        <div className="home-product-grid">
          {group.products.map((product) => (
            <div key={product.product_id} id={`product-${product.product_id}`}>
              <ProductGridCard
                product={product}
                selected={selectedIds.has(product.product_id)}
                onToggle={onToggle}
                highlightQuery={highlightQuery}
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

interface HomeZoneCatalogProps {
  groups: ProductGroup[];
  activeZone: string | null;
  onActiveZoneChange: (zone: string | null) => void;
  selectedIds: Set<string>;
  onToggle: (productId: string) => void;
  highlightQuery?: string;
  searchMode?: boolean;
}

export default function HomeZoneCatalog({
  groups,
  activeZone,
  onActiveZoneChange,
  selectedIds,
  onToggle,
  highlightQuery = "",
  searchMode = false,
}: HomeZoneCatalogProps) {
  if (searchMode) {
    return (
      <div className="home-catalog">
        {groups.map((group) => (
          <ProductShelfSection
            key={group.shelf_zone}
            group={group}
            selectedIds={selectedIds}
            onToggle={onToggle}
            onViewAll={() => onActiveZoneChange(group.shelf_zone)}
            highlightQuery={highlightQuery}
            expanded
          />
        ))}
      </div>
    );
  }

  if (activeZone) {
    const group = groups.find((item) => item.shelf_zone === activeZone);
    if (!group) {
      return null;
    }

    return (
      <div className="home-catalog">
        <div className="home-zone-back-bar">
          <button
            type="button"
            onClick={() => onActiveZoneChange(null)}
            className="home-zone-back-btn"
          >
            ← 全部分区
          </button>
          <span className="text-wx-sm text-wx-secondary">{group.products.length} </span>
        </div>
        <ProductShelfSection
          group={group}
          selectedIds={selectedIds}
          onToggle={onToggle}
          onViewAll={() => {}}
          highlightQuery={highlightQuery}
          expanded
        />
      </div>
    );
  }

  return (
    <div className="home-catalog">
      <p className="home-catalog-hint">按货架分区浏览，点击进入查看该分区全部商</p>
      {groups.map((group) => (
        <ProductShelfSection
          key={group.shelf_zone}
          group={group}
          selectedIds={selectedIds}
          onToggle={onToggle}
          onViewAll={() => onActiveZoneChange(group.shelf_zone)}
          highlightQuery={highlightQuery}
        />
      ))}
    </div>
  );
}
