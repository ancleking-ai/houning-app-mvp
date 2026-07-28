import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { LoadingState } from "../components/AsyncState";
import MpNavBar, { MpButton, MpCellGroup, MpFooterBar, MpPage } from "../components/mp";
import PostPurchaseFlowHint from "../components/postPurchase/PostPurchaseFlowHint";
import PostPurchaseStepBar from "../components/postPurchase/PostPurchaseStepBar";
import PurchaseSuccessOverlay from "../components/postPurchase/PurchaseSuccessOverlay";
import ProductPrice from "../components/ProductPrice";
import { useSelectedProducts } from "../hooks/useSelectedProducts";
import { useUser } from "../context/UserContext";
import ElderCheckoutPage from "./elder/ElderCheckoutPage";
import type { DeliveryConfig, Product } from "../types/api";
import { trackEvent } from "../utils/analytics";
import { formatPriceYuan, sumProductPrices } from "../utils/price";
import { calcSpendPromotion, formatSpendPromoHint } from "../utils/promotions";
import {
  setLastPurchaseContext,
  setLastSuggestions,
  setSelectedProducts,
} from "../utils/storage";

export default function CheckoutPage() {
  const { isElderMode } = useUser();
  if (isElderMode) {
    return <ElderCheckoutPage />;
  }
  return <FamilyCheckoutPage />;
}

function FamilyCheckoutPage() {
  const navigate = useNavigate();
  const { user } = useUser();
  const userId = user?.user_id;
  const { selectedProducts, syncReady } = useSelectedProducts();

  const [products, setProducts] = useState<Product[]>([]);
  const [config, setConfig] = useState<DeliveryConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successOverlay, setSuccessOverlay] = useState(false);

  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliverySlot, setDeliverySlot] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [catalog, deliveryConfig] = await Promise.all([
        api.getProductCatalog(),
        api.getDeliveryConfig(),
      ]);
      setProducts(catalog.groups.flatMap((group) => group.products));
      setConfig(deliveryConfig);
      if (deliveryConfig.slots.length > 0) {
        setDeliverySlot((current) => current || deliveryConfig.slots[0].slot_id);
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

  useEffect(() => {
    if (!user) {
      return;
    }
    setContactName(user.delivery_contact_name ?? user.wechat_nickname ?? "");
    setContactPhone(user.delivery_contact_phone ?? user.phone ?? "");
    setDeliveryAddress(user.delivery_address ?? "");
  }, [user]);

  useEffect(() => {
    if (syncReady && selectedProducts.length === 0 && !loading) {
      navigate("/cart", { replace: true });
    }
  }, [syncReady, selectedProducts.length, loading, navigate]);

  const selectedItems = products.filter((product) =>
    selectedProducts.includes(product.product_id)
  );
  const subtotal = sumProductPrices(selectedItems);
  const promo = calcSpendPromotion(subtotal);
  const deliveryFee =
    config && subtotal >= config.free_delivery_threshold ? 0 : config?.delivery_fee ?? 0;
  const payable = Math.round((promo.payable + deliveryFee) * 100) / 100;
  const promoHint = formatSpendPromoHint(promo);
  const belowMin = config != null && subtotal < config.min_order;

  const executePay = async () => {
    if (!userId || !config || belowMin) {
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      trackEvent("order_checkout_started", {
        product_count: selectedItems.length,
        subtotal,
      });

      const result = await api.checkoutDelivery({
        user_id: userId,
        contact_name: contactName,
        contact_phone: contactPhone,
        delivery_address: deliveryAddress,
        delivery_slot: deliverySlot,
      });

      trackEvent("order_paid", {
        order_id: result.order.order_id,
        total_amount: result.order.total_amount,
        fulfillment_channel: "online_delivery",
      });
      trackEvent("purchase_completed", {
        product_ids: result.purchased_product_ids,
        recipe_count_returned: result.recipes.length,
        fulfillment_channel: "online_delivery",
      });

      setSelectedProducts([]);
      window.dispatchEvent(new Event("selected-products-updated"));

      setLastSuggestions(result.recipes);
      setLastPurchaseContext({
        completed_at: result.purchase_completed_at,
        product_ids: result.purchased_product_ids,
        product_names: result.order.line_items.map((item) => item.product_name),
        recipe_count: result.recipes.length,
        recommendation_context: result.recommendation_context ?? null,
        source_ref: result.source_ref ?? result.order.order_id,
        source_type: "delivery_order",
        care_savings: result.care_savings ?? null,
        houning_closing_note: result.houning_closing_note ?? null,
      });

      setSuccessOverlay(true);
      window.setTimeout(() => {
        navigate("/recommendations", {
          state: {
            justCompleted: true,
            promptShare: true,
            recipeId: result.recipes[0]?.recipe_id ?? null,
            deliverySlot: result.order.delivery_slot_label,
          },
        });
      }, 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : "支付失败");
    } finally {
      setSubmitting(false);
    }
  };

  if (!syncReady || loading) {
    return (
      <MpPage>
        <MpNavBar title="确认订单" />
        <LoadingState text="加载订单..." />
      </MpPage>
    );
  }

  return (
    <>
      <PurchaseSuccessOverlay
        visible={successOverlay}
        productCount={selectedItems.length}
        recipeCount={0}
        title="支付成功"
        subtitle="骑手即将备货，同时为您匹配拿手菜"
      />

      <MpPage footerBar="double">
        <MpNavBar title="确认订单" subtitle="送货到家 · 模拟支付" />

        <div className="mx-3 mt-2 rounded-xl bg-white px-4 py-3 shadow-sm">
          <PostPurchaseStepBar active="purchase" />
          <PostPurchaseFlowHint
            step="purchase"
            message="确认地址与时段后支付，系统将按您买的商品推荐拿手菜"
            className="mt-3"
          />
        </div>

        {config && (
          <div className="mx-3 mt-2 rounded-lg bg-[#fff5f5] px-3 py-2 text-[11px] text-[#8a1f1a]">
            {config.store_name} · {config.delivery_radius_km}km 内配送 · 满 ¥
            {config.free_delivery_threshold} 免运费
          </div>
        )}

        <p className="mx-3 mt-3 text-wx-xs font-medium text-wx-secondary">收货信息</p>
        <MpCellGroup>
          <label className="mp-cell block py-3">
            <span className="mp-cell-label mb-1 block">收货人</span>
            <input
              className="w-full rounded-lg border border-wx-border px-3 py-2 text-wx"
              value={contactName}
              onChange={(event) => setContactName(event.target.value)}
              placeholder="姓名"
            />
          </label>
          <label className="mp-cell block py-3">
            <span className="mp-cell-label mb-1 block">手机号</span>
            <input
              className="w-full rounded-lg border border-wx-border px-3 py-2 text-wx"
              value={contactPhone}
              onChange={(event) => setContactPhone(event.target.value)}
              placeholder="11 位手机号"
              inputMode="tel"
            />
          </label>
          <label className="mp-cell block py-3">
            <span className="mp-cell-label mb-1 block">收货地址</span>
            <textarea
              className="min-h-[72px] w-full rounded-lg border border-wx-border px-3 py-2 text-wx"
              value={deliveryAddress}
              onChange={(event) => setDeliveryAddress(event.target.value)}
              placeholder="小区 / 楼栋 / 门牌号"
            />
          </label>
        </MpCellGroup>

        <p className="mx-3 mt-3 text-wx-xs font-medium text-wx-secondary">配送时段</p>
        <MpCellGroup>
          <div className="px-4 py-3">
            <div className="flex flex-wrap gap-2">
              {(config?.slots ?? []).map((slot) => {
                const active = deliverySlot === slot.slot_id;
                return (
                  <button
                    key={slot.slot_id}
                    type="button"
                    onClick={() => setDeliverySlot(slot.slot_id)}
                    className={[
                      "rounded-full border px-3 py-1.5 text-[11px]",
                      active
                        ? "border-pdd-red bg-pdd-pink text-pdd-red"
                        : "border-wx-border bg-white text-wx-secondary",
                    ].join(" ")}
                  >
                    {slot.label}
                  </button>
                );
              })}
            </div>
          </div>
        </MpCellGroup>

        <p className="mx-3 mt-3 text-wx-xs font-medium text-wx-secondary">
          商品 {selectedItems.length} 件
        </p>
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
            <span>{formatPriceYuan(subtotal)}</span>
          </div>
          {promo.discount > 0 && (
            <div className="mt-2 flex items-center justify-between text-wx">
              <span className="text-wx-secondary">{promo.activeTier?.label}</span>
              <span className="text-wx-red">- {formatPriceYuan(promo.discount)}</span>
            </div>
          )}
          <div className="mt-2 flex items-center justify-between text-wx">
            <span className="text-wx-secondary">配送费</span>
            <span>{deliveryFee > 0 ? formatPriceYuan(deliveryFee) : "免运费"}</span>
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-wx-border pt-2 text-wx">
            <span className="font-medium">实付</span>
            <span className="font-semibold text-wx-red">{formatPriceYuan(payable)}</span>
          </div>
          {promoHint && <p className="mt-2 text-wx-xs text-wx-orange">{promoHint}</p>}
          {belowMin && config && (
            <p className="mt-2 text-wx-xs text-wx-red">
              未满起送价 ¥{config.min_order}，请返回继续选购
            </p>
          )}
          <p className="mt-2 text-wx-xs text-wx-secondary">
            试点环境为模拟支付，不产生真实扣款
          </p>
        </div>

        {error && <p className="px-4 py-3 text-center text-wx-sm text-wx-red">{error}</p>}

        <MpFooterBar>
          <MpButton
            block
            disabled={submitting || belowMin || !deliverySlot}
            onClick={() => void executePay()}
          >
            {submitting ? "支付中…" : `模拟支付 ${formatPriceYuan(payable)}`}
          </MpButton>
          <MpButton variant="default" block onClick={() => navigate("/cart")}>
            返回配送篮
          </MpButton>
        </MpFooterBar>
      </MpPage>
    </>
  );
}
