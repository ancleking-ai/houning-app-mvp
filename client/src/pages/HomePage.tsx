import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import { ErrorState, LoadingState } from "../components/AsyncState";
import ClosingSpecialBanner from "../components/home/ClosingSpecialBanner";
import GroupBuySection from "../components/home/GroupBuySection";
import FlashDealsSection from "../components/home/FlashDealsSection";
import HomeFeedSection from "../components/home/HomeFeedSection";
import HomePromoStrip from "../components/home/HomePromoStrip";
import HomeCareLoopBannerSection from "../components/home/HomeCareLoopBannerSection";
import HomeQuickIcons from "../components/home/HomeQuickIcons";
import FamilyProfileNudgeBanner from "../components/FamilyProfileNudgeBanner";
import HomeSocialBanner from "../components/home/HomeSocialBanner";
import HomeStoreHeader from "../components/home/HomeStoreHeader";
import { MpPage } from "../components/mp";
import { PddStickyCartBar } from "../components/ProductCard";
import { scrollToProduct, useDebouncedValue } from "../components/ProductSearchBar";
import { useSelectedProducts } from "../hooks/useSelectedProducts";
import { useUser } from "../context/UserContext";
import type { ClosingSpecialStatus, InventoryStatus, ProductGroup } from "../types/api";
import { formatProductUnitPrice } from "../utils/price";
import { formatSaleUpdatedAtLabel, setCachedSaleUpdatedAtLabel } from "../utils/saleUpdatedAt";
import { trackEvent } from "../utils/analytics";
import { formatPromoBannerText } from "../utils/promotions";
import { getLastSuggestions } from "../utils/storage";
import { useCareLoopOverview } from "../hooks/useCareLoopOverview";
import ElderHomePage from "./elder/ElderHomePage";

function flattenGroups(groups: ProductGroup[]) {
  return groups.flatMap((group) => group.products);
}

export default function HomePage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const { user, isElderMode } = useUser();
  const { overview: careLoopOverview, loaded: careLoopLoaded } = useCareLoopOverview(
    user?.user_id,
    location.key
  );
  const { selectedProducts, toggleProduct, purchaseCompletedAt } = useSelectedProducts();
  const [groups, setGroups] = useState<ProductGroup[]>([]);
  const [inventory, setInventory] = useState<InventoryStatus | null>(null);
  const [closingSpecials, setClosingSpecials] = useState<ClosingSpecialStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [promoBanner, setPromoBanner] = useState(formatPromoBannerText());
  const [activeZone, setActiveZone] = useState<string | null>(null);
  const searchTrackRef = useRef("");
  const debouncedQuery = useDebouncedValue(searchInput.trim(), 450);
  const topPostPurchaseRecipe = purchaseCompletedAt ? getLastSuggestions()[0] ?? null : null;

  const loadCatalog = useCallback(async (query?: string) => {
    setError(null);
    const catalog = await api.getProductCatalog(query);
    setGroups(catalog.groups);
    if (catalog.promotions?.banner) {
      setPromoBanner(catalog.promotions.banner);
    }
    return catalog;
  }, []);

  const loadClosingSpecials = useCallback(async () => {
    try {
      setClosingSpecials(await api.getClosingSpecials(user?.user_id));
    } catch {
      setClosingSpecials(null);
    }
  }, [user?.user_id]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [catalog, inventoryData, closingData] = await Promise.all([
        api.getProductCatalog(),
        api.getInventoryStatus().catch(() => null),
        api.getClosingSpecials(user?.user_id).catch(() => null),
      ]);
      setGroups(catalog.groups);
      if (catalog.promotions?.banner) {
        setPromoBanner(catalog.promotions.banner);
      }
      setInventory(inventoryData);
      if (inventoryData?.synced_at) {
        setCachedSaleUpdatedAtLabel(formatSaleUpdatedAtLabel(inventoryData.synced_at));
      }
      setClosingSpecials(closingData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败，请重试");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadClosingSpecials();
  }, [loadClosingSpecials]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (loading || searchParams.get("highlight") !== "flash-deals") {
      return;
    }
    const timer = window.setTimeout(() => {
      document.getElementById("flash-deals")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [loading, searchParams]);

  useEffect(() => {
    if (loading) {
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const catalog = await loadCatalog(debouncedQuery || undefined);
        if (cancelled) {
          return;
        }

        if (!debouncedQuery) {
          searchTrackRef.current = "";
          return;
        }

        const count = catalog.groups.flatMap((group) => group.products).length;
        const trackKey = `${debouncedQuery}:${count}`;
        if (searchTrackRef.current === trackKey) {
          return;
        }
        searchTrackRef.current = trackKey;

        trackEvent("product_search", {
          query: debouncedQuery,
          result_count: count,
        });
        if (count === 0) {
          trackEvent("product_search_no_results", { query: debouncedQuery });
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "搜索失败，请重试");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, loadCatalog, loading]);

  const allProducts = useMemo(() => flattenGroups(groups), [groups]);
  const resultCount = allProducts.length;
  const selectedSet = useMemo(() => new Set(selectedProducts), [selectedProducts]);

  const dealProducts = useMemo(() => {
    if (inventory?.on_sale_products?.length) {
      return inventory.on_sale_products.slice(0, 12);
    }
    return allProducts.filter((product) => product.is_on_sale === 1).slice(0, 12);
  }, [inventory, allProducts]);

  const isSearching = debouncedQuery.length > 0;

  useEffect(() => {
    if (isSearching) {
      setActiveZone(null);
    }
  }, [isSearching]);

  if (isElderMode) {
    return <ElderHomePage />;
  }

  return (
    <MpPage>
      <div className="pdd-home pb-safe-nav-action">
        {!loading && (
          <HomeStoreHeader
            searchValue={searchInput}
            onSearchChange={setSearchInput}
            resultCount={isSearching ? resultCount : undefined}
          />
        )}

        {loading && <LoadingState text="加载商品..." />}

        {!loading && error && (
          <ErrorState message="加载失败，请重试" onRetry={() => void load()} />
        )}

        {!loading && !error && (
          <>
            {!isSearching && (
              <>
                <HomeCareLoopBannerSection
                  overview={careLoopOverview}
                  loaded={careLoopLoaded}
                />
                <HomeQuickIcons
                  hasPostPurchase={Boolean(purchaseCompletedAt)}
                  careLoopOverview={careLoopOverview}
                />
                <FamilyProfileNudgeBanner variant="home" />
                <HomePromoStrip banner={promoBanner} />
                <ClosingSpecialBanner status={closingSpecials} />
                <FlashDealsSection
                  products={dealProducts}
                  syncedAt={inventory?.synced_at}
                  saleUpdatedAtLabel={
                    inventory?.synced_at
                      ? formatSaleUpdatedAtLabel(inventory.synced_at)
                      : undefined
                  }
                />
                <GroupBuySection products={allProducts} />
                <HomeSocialBanner />
                <HomeFeedSection
                  groups={groups}
                  allProducts={allProducts}
                  activeZone={activeZone}
                  onActiveZoneChange={setActiveZone}
                  selectedIds={selectedSet}
                  onToggle={toggleProduct}
                />
              </>
            )}

            {isSearching && resultCount > 0 && (
              <section className="home-search-hits mx-2 mt-2">
                <p className="home-search-hits-title">
                  找到 {resultCount} 个「{debouncedQuery}」相关商品
                </p>
                <div className="home-search-hits-list">
                  {allProducts.slice(0, 8).map((product) => (
                    <button
                      key={product.product_id}
                      type="button"
                      onClick={() => scrollToProduct(product.product_id)}
                      className="home-search-hit"
                    >
                      <span className="truncate">{product.product_name}</span>
                      <span className="shrink-0 font-semibold text-pdd-red">
                        {formatProductUnitPrice(product.price, product.unit)}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {isSearching && (
              <div id="home-catalog" className="mx-2 mt-2">
                {groups.length === 0 ? (
                  <p className="rounded-xl bg-white px-4 py-8 text-center text-wx-sm text-wx-secondary">
                    没有「{debouncedQuery}」相关商品，试试「白菜」「zhu（猪）」等
                  </p>
                ) : (
                  <HomeFeedSection
                    groups={groups}
                    allProducts={allProducts}
                    activeZone={activeZone}
                    onActiveZoneChange={setActiveZone}
                    selectedIds={selectedSet}
                    onToggle={toggleProduct}
                    highlightQuery={debouncedQuery}
                  />
                )}
              </div>
            )}

            {!isSearching && groups.length === 0 && (
              <div className="mx-2 mb-4 rounded-xl bg-white px-4 py-6 text-center shadow-sm">
                <p className="text-wx font-medium text-wx-text">暂无商品数据</p>
                <p className="mt-2 text-left text-wx-sm leading-relaxed text-wx-secondary">请在后端终端依次执行 seed 后刷新本页。</p>
                <button
                  type="button"
                  onClick={() => void load()}
                  className="mt-4 rounded-full bg-pdd-red px-6 py-2.5 text-[15px] font-semibold text-white active:opacity-80"
                >
                  我已导入，刷新
                </button>
              </div>
            )}
          </>
        )}

        {!loading && (
          <div className="home-cart-dock">
            <PddStickyCartBar
              count={selectedProducts.length}
              products={allProducts}
              selectedIds={selectedSet}
              purchaseCompletedAt={purchaseCompletedAt}
              topPostPurchaseRecipe={topPostPurchaseRecipe}
            />
          </div>
        )}
      </div>
    </MpPage>
  );
}
