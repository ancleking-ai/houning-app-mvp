import { useCallback, useEffect, useState } from "react";

import { Link, useNavigate } from "react-router-dom";

import { api } from "../api/client";

import { LoadingState } from "../components/AsyncState";

import MpNavBar, { MpButton, MpCellGroup, MpFooterBar, MpPage } from "../components/mp";

import PostPurchaseFlowHint from "../components/postPurchase/PostPurchaseFlowHint";
import PostPurchaseStepBar from "../components/postPurchase/PostPurchaseStepBar";
import PurchaseSuccessOverlay from "../components/postPurchase/PurchaseSuccessOverlay";

import ProductPrice from "../components/ProductPrice";

import { useSelectedProducts } from "../hooks/useSelectedProducts";

import {

  setLastPurchaseContext,

  setLastSuggestions,

} from "../utils/storage";

import type { Product } from "../types/api";

import { trackEvent } from "../utils/analytics";

import { formatPriceYuan, sumProductPrices } from "../utils/price";

import { calcSpendPromotion, formatSpendPromoHint } from "../utils/promotions";



export default function CartPage() {

  const navigate = useNavigate();

  const {

    selectedProducts,

    completePurchase,

    clearProducts,

    resetPurchase,

    syncReady,

    purchaseCompletedAt,

  } = useSelectedProducts();

  const [products, setProducts] = useState<Product[]>([]);

  const [loading, setLoading] = useState(true);

  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [successOverlay, setSuccessOverlay] = useState<{
    productCount: number;
    recipeCount: number;
  } | null>(null);



  const load = useCallback(async () => {

    setLoading(true);

    try {

      const catalog = await api.getProductCatalog();

      setProducts(catalog.groups.flatMap((group) => group.products));

    } catch (err) {

      setError(err instanceof Error ? err.message : "加载失败");

    } finally {

      setLoading(false);

    }

  }, []);



  useEffect(() => {

    void load();

  }, [load]);



  useEffect(() => {

    if (syncReady && selectedProducts.length > 0 && !purchaseCompletedAt) {

      trackEvent("cart_viewed", {

        item_count: selectedProducts.length,

      });

    }

  }, [syncReady, selectedProducts.length, purchaseCompletedAt]);



  const handleComplete = async () => {

    if (selectedProducts.length === 0) {

      return;

    }

    setSubmitting(true);

    setError(null);

    try {

      const result = await completePurchase();

      const selectedItems = products.filter((product) =>

        result.purchased_product_ids.includes(product.product_id)

      );

      trackEvent("purchase_completed", {

        product_ids: result.purchased_product_ids,

        recipe_count_returned: result.recipes.length,

      });

      setLastSuggestions(result.recipes);

      setLastPurchaseContext({

        completed_at: result.purchase_completed_at,

        product_ids: result.purchased_product_ids,

        product_names: selectedItems.map((item) => item.product_name),

        recipe_count: result.recipes.length,

        recommendation_context: result.recommendation_context ?? null,

      });

      setSuccessOverlay({
        productCount: selectedItems.length,
        recipeCount: result.recipes.length,
      });

      window.setTimeout(() => {
        navigate("/recommendations", {

          state: {

            justCompleted: true,

            promptShare: true,

            recipeId: result.recipes[0]?.recipe_id ?? null,

          },

        });
        setSuccessOverlay(null);
      }, 1200);

    } catch (err) {

      setError(err instanceof Error ? err.message : "完成采购失败");

    } finally {

      setSubmitting(false);

    }

  };



  if (!syncReady || loading) {

    return (

      <MpPage>

        <MpNavBar title="购物车" />

        <LoadingState text="加载购物车..." />

      </MpPage>

    );

  }



  if (selectedProducts.length === 0) {

    return (

      <MpPage>

        <MpNavBar title="购物车" />

        <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 px-6 text-center">

          <p className="text-wx text-wx-text">购物车还是空的</p>

          <p className="text-wx-sm text-wx-secondary">请先在首页或分类页挑选商品</p>

          <div className="flex flex-wrap items-center justify-center gap-3">

            <Link to="/categories" className="mp-btn-default px-8">

              去分类

            </Link>

            <Link to="/" className="mp-btn-primary px-8">

              去首页

            </Link>

          </div>

        </div>

      </MpPage>

    );

  }



  const selectedItems = products.filter((product) =>

    selectedProducts.includes(product.product_id)

  );

  const total = sumProductPrices(selectedItems);

  const promo = calcSpendPromotion(total);

  const promoHint = formatSpendPromoHint(promo);



  if (purchaseCompletedAt) {

    return (

      <MpPage footerBar>

        <MpNavBar title="购物车" subtitle="第 2 步 · 拿手菜已就绪" />

        <div className="mx-3 mt-2">
          <PostPurchaseStepBar active="recipes" />
        </div>
        <PostPurchaseFlowHint step="recipes" />

        <div className="pdd-post-success mx-3 mt-3">
          <p className="text-wx-sm text-wx-secondary">
            您已采购 {selectedItems.length} 样商品。下一步：选一道拿手菜看做法，再生成清单。
          </p>
        </div>

        <MpCellGroup>

          {selectedItems.map((product) => (

            <div key={product.product_id} className="mp-cell items-start py-3 opacity-80">

              <div className="min-w-0 flex-1">

                <div className="mp-cell-label">{product.product_name}</div>

                <div className="mt-1">

                  <ProductPrice product={product} align="left" />

                </div>

              </div>

            </div>

          ))}

        </MpCellGroup>

        <MpFooterBar>

          <MpButton block onClick={() => navigate("/recommendations")}>
            查看拿手菜推荐 →
          </MpButton>

          <MpButton

            variant="default"

            block

            onClick={() => void resetPurchase().then(() => navigate("/"))}

          >

            开始新一轮采购

          </MpButton>

        </MpFooterBar>

      </MpPage>

    );

  }



  return (

    <>

      <PurchaseSuccessOverlay

        visible={Boolean(successOverlay)}

        productCount={successOverlay?.productCount ?? 0}

        recipeCount={successOverlay?.recipeCount ?? 0}

      />

      <MpPage footerBar="double">

      <MpNavBar

        title="购物车"

        subtitle={

          promo.discount > 0

            ? `共 ${selectedItems.length} 件 · 实付 ${formatPriceYuan(promo.payable)}`

            : `共 ${selectedItems.length} 件 · 参考合计 ${formatPriceYuan(total)}`

        }

      />



      <div className="mx-3 mt-2 rounded-xl bg-white px-4 py-3 shadow-sm">

        <PostPurchaseStepBar active="purchase" />
        <PostPurchaseFlowHint step="purchase" className="mt-3" />

      </div>



      <MpCellGroup>

        {selectedItems.map((product) => (

          <div key={product.product_id} className="mp-cell items-start py-3">

            <div className="min-w-0 flex-1">

              <div className="mp-cell-label">{product.product_name}</div>

              <div className="mt-1">

                <ProductPrice product={product} align="left" />

              </div>

            </div>

          </div>

        ))}

      </MpCellGroup>



      <div className="mp-panel mx-3 mt-2 px-4 py-3">

        <div className="flex items-center justify-between text-wx">

          <span className="text-wx-secondary">商品合计</span>

          <span className="font-semibold text-wx-text">{formatPriceYuan(total)}</span>

        </div>

        {promo.discount > 0 && (

          <div className="mt-2 flex items-center justify-between text-wx">

            <span className="text-wx-secondary">{promo.activeTier?.label}</span>

            <span className="font-semibold text-wx-red">- {formatPriceYuan(promo.discount)}</span>

          </div>

        )}

        <div className="mt-2 flex items-center justify-between border-t border-wx-border pt-2 text-wx">

          <span className="font-medium text-wx-text">实付参考</span>

          <span className="font-semibold text-wx-red">{formatPriceYuan(promo.payable)}</span>

        </div>

        {promoHint && <p className="mt-2 text-wx-xs text-wx-orange">{promoHint}</p>}

        <p className="mt-1 text-wx-xs text-wx-secondary">按单件标价估算，实际以收银为准</p>

      </div>



      {error && <p className="px-4 py-3 text-center text-wx-sm text-wx-red">{error}</p>}



      <div className="h-2" aria-hidden />



      <MpFooterBar>

        <MpButton block disabled={submitting} onClick={() => void handleComplete()}>

          {submitting ? "正在匹配菜谱…" : "完成采购 · 看拿手菜"}

        </MpButton>

        <button type="button" onClick={() => clearProducts()} className="mp-btn-default mp-btn-block">

          清空购物车

        </button>

      </MpFooterBar>

    </MpPage>

    </>

  );

}

