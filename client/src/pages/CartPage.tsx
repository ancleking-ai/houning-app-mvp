import { useCallback, useEffect, useState } from "react";

import { Link, useNavigate } from "react-router-dom";

import { LoadingState } from "../components/AsyncState";

import MpNavBar, { MpButton, MpCellGroup, MpFooterBar, MpPage } from "../components/mp";

import PostPurchaseFlowHint from "../components/postPurchase/PostPurchaseFlowHint";
import PostPurchaseStepBar from "../components/postPurchase/PostPurchaseStepBar";

import ProductPrice from "../components/ProductPrice";

import { useSelectedProducts } from "../hooks/useSelectedProducts";
import { useUser } from "../context/UserContext";
import ElderCartPage from "./elder/ElderCartPage";

import type { DeliveryOrder, Product } from "../types/api";

import { api } from "../api/client";

import { trackEvent } from "../utils/analytics";

import { formatPriceYuan, sumProductPrices } from "../utils/price";

import { calcSpendPromotion, formatSpendPromoHint } from "../utils/promotions";



export default function CartPage() {
  const { isElderMode } = useUser();
  if (isElderMode) {
    return <ElderCartPage />;
  }
  return <FamilyCartPage />;
}

function FamilyCartPage() {
  const navigate = useNavigate();

  const {

    selectedProducts,

    clearProducts,

    resetPurchase,

    syncReady,

    purchaseCompletedAt,

    lastOrder,

  } = useSelectedProducts();

  const [products, setProducts] = useState<Product[]>([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState<string | null>(null);

  const [minOrder, setMinOrder] = useState(29);



  const load = useCallback(async () => {

    setLoading(true);

    try {

      const [catalog, config] = await Promise.all([

        api.getProductCatalog(),

        api.getDeliveryConfig(),

      ]);

      setProducts(catalog.groups.flatMap((group) => group.products));

      setMinOrder(config.min_order);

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



  if (!syncReady || loading) {

    return (

      <MpPage>

        <MpNavBar title="配送篮" />

        <LoadingState text="加载配送篮..." />

      </MpPage>

    );

  }



  if (purchaseCompletedAt && selectedProducts.length === 0) {

    return (

      <PostPurchaseCartView

        lastOrder={lastOrder}

        onReset={() => void resetPurchase().then(() => navigate("/"))}

        onRecommendations={() => navigate("/recommendations")}

      />

    );

  }



  if (selectedProducts.length === 0) {

    return (

      <MpPage>

        <MpNavBar title="配送篮" />

        <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 px-6 text-center">

          <p className="text-wx text-wx-text">配送篮还是空的</p>

          <p className="text-wx-sm text-wx-secondary">线上选购，送货到家后再推荐拿手菜</p>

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

  const belowMin = total < minOrder;



  return (

    <MpPage footerBar="double">

      <MpNavBar

        title="配送篮"

        subtitle={

          promo.discount > 0

            ? `共 ${selectedItems.length} 件 · 实付 ${formatPriceYuan(promo.payable)}`

            : `共 ${selectedItems.length} 件 · 合计 ${formatPriceYuan(total)}`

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

          <span className="font-medium text-wx-text">预估实付</span>

          <span className="font-semibold text-wx-red">{formatPriceYuan(promo.payable)}</span>

        </div>

        {promoHint && <p className="mt-2 text-wx-xs text-wx-orange">{promoHint}</p>}

        {belowMin && (

          <p className="mt-2 text-wx-xs text-wx-red">未满起送价 ¥{minOrder}，请继续选购</p>

        )}

        <p className="mt-1 text-wx-xs text-wx-secondary">送货到家 · 支付成功后推荐拿手菜</p>

      </div>



      {error && <p className="px-4 py-3 text-center text-wx-sm text-wx-red">{error}</p>}



      <div className="h-2" aria-hidden />



      <MpFooterBar>

        <MpButton block disabled={belowMin} onClick={() => navigate("/checkout")}>

          {belowMin ? `还差 ¥${(minOrder - total).toFixed(2)} 起送` : "去结算 · 送货到家"}

        </MpButton>

        <button type="button" onClick={() => clearProducts()} className="mp-btn-default mp-btn-block">

          清空配送篮

        </button>

      </MpFooterBar>

    </MpPage>

  );

}



function PostPurchaseCartView({

  lastOrder,

  onReset,

  onRecommendations,

}: {

  lastOrder: DeliveryOrder | null;

  onReset: () => void;

  onRecommendations: () => void;

}) {

  const items = lastOrder?.line_items ?? [];



  return (

    <MpPage footerBar>

      <MpNavBar title="配送篮" subtitle="订单已支付 · 拿手菜已就绪" />

      <div className="mx-3 mt-2">

        <PostPurchaseStepBar active="recipes" />

      </div>

      <PostPurchaseFlowHint step="recipes" />



      <div className="pdd-post-success mx-3 mt-3">

        <p className="text-wx-sm text-wx-secondary">

          {lastOrder

            ? `订单已支付 · 预计 ${lastOrder.delivery_slot_label} 送达`

            : "订单已支付，可根据所购商品查看拿手菜推荐"}

        </p>

      </div>



      <MpCellGroup>

        {items.map((product) => (

          <div key={product.product_id} className="mp-cell items-start py-3 opacity-80">

            <div className="min-w-0 flex-1">

              <div className="mp-cell-label">{product.product_name}</div>

              <div className="mt-1 text-wx-sm text-wx-red">¥{product.price.toFixed(2)}</div>

            </div>

          </div>

        ))}

      </MpCellGroup>



      <MpFooterBar>

        <MpButton block onClick={onRecommendations}>

          查看拿手菜推荐 →

        </MpButton>

        <MpButton variant="default" block onClick={onReset}>

          开始新一轮选购

        </MpButton>

      </MpFooterBar>

    </MpPage>

  );

}
