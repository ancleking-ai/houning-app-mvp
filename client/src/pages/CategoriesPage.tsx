import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../api/client";
import { ErrorState, LoadingState } from "../components/AsyncState";
import HomeFeedSection from "../components/home/HomeFeedSection";
import { MpPage } from "../components/mp";
import { PddStickyCartBar } from "../components/ProductCard";
import { useSelectedProducts } from "../hooks/useSelectedProducts";
import type { ProductGroup } from "../types/api";
import { getProductVisual } from "../utils/productVisual";
import { buildZoneTabs } from "../components/home/ZoneShortcutBar";

function flattenGroups(groups: ProductGroup[]) {
  return groups.flatMap((group) => group.products);
}

export default function CategoriesPage() {
  const { selectedProducts, toggleProduct, purchaseCompletedAt } = useSelectedProducts();
  const [groups, setGroups] = useState<ProductGroup[]>([]);
  const [activeZone, setActiveZone] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const catalog = await api.getProductCatalog();
      setGroups(catalog.groups);
      if (catalog.groups.length > 0) {
        setActiveZone(catalog.groups[0].shelf_zone);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const allProducts = useMemo(() => flattenGroups(groups), [groups]);
  const selectedSet = useMemo(() => new Set(selectedProducts), [selectedProducts]);
  const zoneTabs = buildZoneTabs(groups.map((group) => group.shelf_zone));

  return (
    <MpPage>
      <div className="pdd-home pb-safe-nav-action">
        <header className="pdd-header">
          <div className="pdd-header-top">
            <span className="pdd-brand">商品分类</span>
          </div>
        </header>

        {loading && <LoadingState text="加载分类..." />}
        {!loading && error && (
          <ErrorState message="加载失败" onRetry={() => void load()} />
        )}

        {!loading && !error && (
          <div className="flex min-h-[60vh]">
            <nav
              className="w-[88px] shrink-0 bg-[#f8f8f8] py-2"
              aria-label="货架分类"
            >
              {zoneTabs.map((item) => {
                const visual = getProductVisual(item.zone, null);
                const active = activeZone === item.zone;
                return (
                  <button
                    key={item.zone}
                    type="button"
                    onClick={() => setActiveZone(item.zone)}
                    className={[
                      "flex w-full flex-col items-center gap-0.5 px-1 py-3 text-[11px] active:opacity-70",
                      active
                        ? "bg-white font-semibold text-pdd-red"
                        : "text-wx-secondary",
                    ].join(" ")}
                  >
                    <span className="text-base" aria-hidden>
                      {visual.emoji}
                    </span>
                    {item.label}
                  </button>
                );
              })}
            </nav>

            <div className="min-w-0 flex-1 bg-white px-2 py-2">
              <HomeFeedSection
                groups={groups}
                allProducts={allProducts}
                activeZone={activeZone}
                onActiveZoneChange={setActiveZone}
                selectedIds={selectedSet}
                onToggle={toggleProduct}
                showChips={false}
                title={activeZone ?? "全部商品"}
              />
            </div>
          </div>
        )}

        {!loading && (
          <div className="home-cart-dock">
            <PddStickyCartBar
              count={selectedProducts.length}
              products={allProducts}
              selectedIds={selectedSet}
              purchaseCompletedAt={purchaseCompletedAt}
            />
          </div>
        )}
      </div>
    </MpPage>
  );
}
