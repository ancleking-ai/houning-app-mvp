import type { ProductGroup } from "../../types/api";
import { ProductGridCard, ProductPreviewCard } from "../ProductCard";
import { getProductVisual } from "../../utils/productVisual";
import { buildZoneTabs, ZoneTabGrid } from "./ZoneShortcutBar";

interface HomeShelfPanelProps {
  groups: ProductGroup[];
  activeZone: string | null;
  onActiveZoneChange: (zone: string | null) => void;
  selectedIds: Set<string>;
  onToggle: (productId: string) => void;
}

export default function HomeShelfPanel({
  groups,
  activeZone,
  onActiveZoneChange,
  selectedIds,
  onToggle,
}: HomeShelfPanelProps) {
  const zoneTabs = buildZoneTabs(groups.map((group) => group.shelf_zone));
  const activeGroup =
    activeZone != null ? groups.find((group) => group.shelf_zone === activeZone) : null;

  if (groups.length === 0) {
    return null;
  }

  return (
    <section className="home-shelf-panel">
      <h2 className="home-shelf-panel-title">货架分区</h2>

      <ZoneTabGrid
        zones={zoneTabs}
        activeZone={activeZone}
        onZoneSelect={onActiveZoneChange}
      />

      <div className="home-shelf-panel-body">
        {activeGroup ? (
          <>
            <div className="home-shelf-panel-meta">
              <span className="home-shelf-panel-meta-icon" aria-hidden>
                {getProductVisual(activeGroup.shelf_zone, null).emoji}
              </span>
              <div>
                <p className="home-shelf-panel-meta-title">{activeGroup.shelf_zone}</p>
                <p className="home-shelf-panel-meta-count">
                  {activeGroup.products.length} 件在售
                </p>
              </div>
            </div>
            <div className="home-product-grid">
              {activeGroup.products.map((product) => (
                <div key={product.product_id} id={`product-${product.product_id}`}>
                  <ProductGridCard
                    product={product}
                    selected={selectedIds.has(product.product_id)}
                    onToggle={onToggle}
                  />
                </div>
              ))}
            </div>
          </>
        ) : (
          <>
            <p className="home-shelf-panel-hint">各分区精选预览，点击分区标签或「进入」查看全部</p>
            {groups.map((group) => (
              <PanelZonePreview
                key={group.shelf_zone}
                group={group}
                selectedIds={selectedIds}
                onToggle={onToggle}
                onViewAll={() => onActiveZoneChange(group.shelf_zone)}
              />
            ))}
          </>
        )}
      </div>
    </section>
  );
}

function PanelZonePreview({
  group,
  selectedIds,
  onToggle,
  onViewAll,
}: {
  group: ProductGroup;
  selectedIds: Set<string>;
  onToggle: (productId: string) => void;
  onViewAll: () => void;
}) {
  const visual = getProductVisual(group.shelf_zone, null);
  const previewProducts = (group.products ?? []).slice(0, 4);

  return (
    <div
      id={`shelf-${encodeURIComponent(group.shelf_zone)}`}
      className="home-panel-zone"
    >
      <button type="button" onClick={onViewAll} className="home-panel-zone-head">
        <span className="home-shelf-icon" aria-hidden>
          {visual.emoji}
        </span>
        <div className="min-w-0 flex-1 text-left">
          <h3 className="home-shelf-title">{group.shelf_zone}</h3>
          <p className="home-shelf-count">{group.products?.length ?? 0} 件在售</p>
        </div>
        <span className="home-shelf-enter">进入 </span>
      </button>

      {previewProducts.length > 0 ? (
        <div className="home-panel-zone-grid">
          {previewProducts.map((product) => (
            <ProductPreviewCard
              key={product.product_id}
              product={product}
              selected={selectedIds.has(product.product_id)}
              onToggle={onToggle}
            />
          ))}
        </div>
      ) : (
        <p className="home-panel-zone-empty">暂无商品</p>
      )}

      {(group.products?.length ?? 0) > previewProducts.length && (
        <button type="button" onClick={onViewAll} className="home-panel-zone-more">
          查看 {group.shelf_zone} 全部 {group.products.length} 件 ›
        </button>
      )}
    </div>
  );
}
