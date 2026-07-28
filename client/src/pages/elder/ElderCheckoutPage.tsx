import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../api/client";
import { LoadingState } from "../../components/AsyncState";
import ElderCheckoutConfirm, {
  buildCheckoutSummary,
} from "../../components/checkout/ElderCheckoutConfirm";
import ElderConfirmDialog from "../../components/elder/ElderConfirmDialog";
import ElderStaffAssistDialog, { telHref } from "../../components/elder/ElderStaffAssistDialog";
import MpNavBar, { MpPage } from "../../components/mp";
import { useAssistant } from "../../context/AssistantContext";
import { useSelectedProducts } from "../../hooks/useSelectedProducts";
import { useUser } from "../../context/UserContext";
import {
  ELDER_DEFAULT_STORE_PHONE,
  ELDER_PAYMENT_SAFETY_HINT,
  ELDER_STORE_NAME,
} from "../../constants/elderMode";
import type { DeliveryConfig, ElderOrderAnomalyResult, Product } from "../../types/api";
import { trackEvent } from "../../utils/analytics";
import { speakElderFeedback } from "../../utils/elderFeedbackScripts";
import { speakText, stopSpeaking } from "../../utils/speechSynthesis";
import { formatPriceYuan, sumProductPrices } from "../../utils/price";
import { calcSpendPromotion } from "../../utils/promotions";
import {
  setLastPurchaseContext,
  setLastSuggestions,
  setSelectedProducts,
} from "../../utils/storage";

export default function ElderCheckoutPage() {
  const navigate = useNavigate();
  const { user } = useUser();
  const userId = user?.user_id;
  const { openAssistantWithPrompt } = useAssistant();
  const { selectedProducts, syncReady } = useSelectedProducts();

  const [products, setProducts] = useState<Product[]>([]);
  const [config, setConfig] = useState<DeliveryConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elderConfirmOpen, setElderConfirmOpen] = useState(false);
  const [anomalyOpen, setAnomalyOpen] = useState(false);
  const [anomaly, setAnomaly] = useState<ElderOrderAnomalyResult | null>(null);
  const [assistOpen, setAssistOpen] = useState(false);
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [notifyDone, setNotifyDone] = useState(false);
  const [editingContact, setEditingContact] = useState(false);
  const [slotExpanded, setSlotExpanded] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);

  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliverySlot, setDeliverySlot] = useState("");
  const [storePhone, setStorePhone] = useState(ELDER_DEFAULT_STORE_PHONE);
  const [storeName, setStoreName] = useState(ELDER_STORE_NAME);
  const [safetyHint, setSafetyHint] = useState(ELDER_PAYMENT_SAFETY_HINT);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [catalog, deliveryConfig, elderConfig] = await Promise.all([
        api.getProductCatalog(),
        api.getDeliveryConfig(),
        api.getElderModeConfig().catch(() => null),
      ]);
      setProducts(catalog.groups.flatMap((group) => group.products));
      setConfig(deliveryConfig);
      if (deliveryConfig.slots.length > 0) {
        setDeliverySlot((current) => current || deliveryConfig.slots[0].slot_id);
      }
      if (elderConfig?.store_phone) {
        setStorePhone(elderConfig.store_phone);
      }
      if (elderConfig?.store_name) {
        setStoreName(elderConfig.store_name);
      }
      if (elderConfig?.payment_safety_hint) {
        setSafetyHint(elderConfig.payment_safety_hint);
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
    if (!userId) {
      return;
    }
    let cancelled = false;
    void api.getLatestDeliveryOrder(userId).then(({ order }) => {
      if (cancelled || !order) {
        return;
      }
      setContactName((current) => current || order.contact_name);
      setContactPhone((current) => current || order.contact_phone);
      setDeliveryAddress((current) => current || order.delivery_address);
      if (order.delivery_slot) {
        setDeliverySlot((current) => current || order.delivery_slot);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (syncReady && selectedProducts.length === 0 && !loading) {
      navigate("/cart", { replace: true });
    }
  }, [syncReady, selectedProducts.length, loading, navigate]);

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  const selectedItems = products.filter((product) =>
    selectedProducts.includes(product.product_id)
  );
  const subtotal = sumProductPrices(selectedItems);
  const promo = calcSpendPromotion(subtotal);
  const deliveryFee =
    config && subtotal >= config.free_delivery_threshold ? 0 : config?.delivery_fee ?? 0;
  const payable = Math.round((promo.payable + deliveryFee) * 100) / 100;
  const belowMin = config != null && subtotal < config.min_order;
  const deliverySlotLabel =
    config?.slots.find((slot) => slot.slot_id === deliverySlot)?.label ?? deliverySlot;

  const openPayConfirm = () => {
    setElderConfirmOpen(true);
    speakText(
      buildCheckoutSummary({
        contactName,
        contactPhone,
        deliveryAddress,
        deliverySlotLabel,
        items: selectedItems,
        payable,
      })
    );
  };

  const executePay = async (options?: { notifyFamilyAnomaly?: boolean }) => {
    if (!userId || !config || belowMin) {
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      trackEvent("elder_checkout_start", {
        item_count: selectedItems.length,
        payable,
      });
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

      trackEvent("elder_pay_success", {
        order_id: result.order.order_id,
        payable: result.order.total_amount,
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

      const productNames = result.order.line_items.map((item) => item.product_name);
      void api
        .notifyElderFamily({
          user_id: userId,
          product_names: productNames,
          source: options?.notifyFamilyAnomaly ? "anomaly" : "checkout",
          order_id: result.order.order_id,
          amount: result.order.total_amount,
        })
        .catch(() => undefined);

      setSelectedProducts([]);
      window.dispatchEvent(new Event("selected-products-updated"));

      setLastSuggestions(result.recipes);
      setLastPurchaseContext({
        completed_at: result.purchase_completed_at,
        product_ids: result.purchased_product_ids,
        product_names: productNames,
        recipe_count: result.recipes.length,
        recommendation_context: result.recommendation_context ?? null,
        source_ref: result.source_ref ?? result.order.order_id,
        source_type: "delivery_order",
        care_savings: result.care_savings ?? null,
        houning_closing_note: result.houning_closing_note ?? null,
      });

      speakElderFeedback("pay_success", {
        amount: result.order.total_amount.toFixed(2),
        slot: result.order.delivery_slot_label,
      });

      navigate(`/elder/order-success/${result.order.order_id}`, {
        replace: true,
        state: {
          payable: result.order.total_amount,
          slot: result.order.delivery_slot_label,
        },
      });
    } catch (err) {
      speakElderFeedback("pay_fail");
      setError(err instanceof Error ? err.message : "支付失败");
    } finally {
      setSubmitting(false);
      setElderConfirmOpen(false);
      setAnomalyOpen(false);
    }
  };

  const requestPay = async () => {
    if (!userId || !config || belowMin || !deliverySlot) {
      return;
    }
    if (!contactName.trim() || !contactPhone.trim() || deliveryAddress.trim().length < 5) {
      setEditingContact(true);
      setError("请先填写收货人、手机号和地址");
      return;
    }

    try {
      const anomalyResult = await api.checkElderOrderAnomaly({
        user_id: userId,
        payable,
        product_ids: selectedItems.map((item) => item.product_id),
      });
      if (anomalyResult.is_anomaly) {
        setAnomaly(anomalyResult);
        setAnomalyOpen(true);
        trackEvent("elder_anomaly_confirm_show", {
          payable,
          reasons: anomalyResult.reasons.length,
        });
        return;
      }
    } catch {
      /* soft-fail: continue normal confirm */
    }

    openPayConfirm();
  };

  const notifyStore = async (source: "checkout" | "phone") => {
    if (!userId) {
      return;
    }
    setNotifyBusy(true);
    try {
      await api.createElderAssistRequest({
        user_id: userId,
        source,
        note: source === "checkout" ? "结算页 · 请求店员协助" : "结算页 · 打电话",
      });
      setNotifyDone(true);
      trackEvent("elder_assist_request", { source });
    } catch {
      /* ignore */
    } finally {
      setNotifyBusy(false);
    }
  };

  if (!syncReady || loading) {
    return (
      <MpPage>
        <MpNavBar title="确认订单" showBack onBack={() => navigate("/cart")} />
        <LoadingState text="加载订单…" />
      </MpPage>
    );
  }

  const anomalySummary = anomaly
    ? `这笔订单需要再确认一下：\n${anomaly.reasons.join("；")}\n\n实付 ${formatPriceYuan(payable)}。确认继续支付吗？这只是提醒，您也可以先呼叫店员。`
    : "";

  return (
    <>
      <ElderConfirmDialog
        open={anomalyOpen}
        title="金额偏大，再确认一次"
        summary={anomalySummary}
        primaryLabel="确认并继续支付"
        secondaryLabel="先不付"
        extraLabel={anomaly?.suggest_notify_family ? "通知家人后继续" : undefined}
        speakOnOpen
        showReplay
        onConfirm={() => {
          setAnomalyOpen(false);
          openPayConfirm();
        }}
        onExtra={() => {
          setAnomalyOpen(false);
          void executePay({ notifyFamilyAnomaly: true });
        }}
        onCancel={() => setAnomalyOpen(false)}
      />

      <ElderCheckoutConfirm
        open={elderConfirmOpen}
        contactName={contactName}
        contactPhone={contactPhone}
        deliveryAddress={deliveryAddress}
        deliverySlotLabel={deliverySlotLabel}
        items={selectedItems}
        payable={payable}
        onConfirm={() => void executePay()}
        onCancel={() => setElderConfirmOpen(false)}
      />

      <ElderStaffAssistDialog
        open={assistOpen}
        storePhone={storePhone}
        storeName={storeName}
        notifyBusy={notifyBusy}
        notifyDone={notifyDone}
        onNotifyStore={() => {
          void notifyStore("checkout");
        }}
        onCall={() => {
          void notifyStore("phone").finally(() => {
            window.location.href = telHref(storePhone);
          });
        }}
        onAskAssistant={() => {
          setAssistOpen(false);
          openAssistantWithPrompt("找店长");
        }}
        onCancel={() => {
          setAssistOpen(false);
          setNotifyDone(false);
        }}
      />

      <MpPage>
        <div className="pb-safe-elder-home">
          <MpNavBar title="确认订单" subtitle="送货到家" showBack onBack={() => navigate("/cart")} />

          <p className="elder-home-safety mx-3 mt-3">{safetyHint}</p>

          <section className="mx-3 mt-4 rounded-xl border border-[#E5E5E5] bg-white p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-xl font-bold text-[#111111]">送到这里</p>
                <p className="mt-2 text-lg text-[#111111]">
                  {contactName || "（未填收货人）"} · {contactPhone || "（未填手机）"}
                </p>
                <p className="mt-1 text-lg leading-snug text-[#333333]">
                  {deliveryAddress || "请先填写收货地址"}
                </p>
              </div>
              <button
                type="button"
                className="shrink-0 rounded-xl border-2 border-[#E5E5E5] px-3 py-2 text-base text-emerald-800"
                onClick={() => setEditingContact((value) => !value)}
              >
                {editingContact ? "收起" : "修改"}
              </button>
            </div>

            {editingContact && (
              <div className="mt-4 space-y-3 border-t border-[#E5E5E5] pt-4">
                <label className="block">
                  <span className="mb-1 block text-base text-[#333333]">收货人</span>
                  <input
                    className="w-full rounded-xl border-2 border-[#E5E5E5] px-3 py-3 text-lg"
                    value={contactName}
                    onChange={(event) => setContactName(event.target.value)}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-base text-[#333333]">手机号</span>
                  <input
                    className="w-full rounded-xl border-2 border-[#E5E5E5] px-3 py-3 text-lg"
                    value={contactPhone}
                    onChange={(event) => setContactPhone(event.target.value)}
                    inputMode="tel"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-base text-[#333333]">收货地址</span>
                  <textarea
                    className="min-h-[88px] w-full rounded-xl border-2 border-[#E5E5E5] px-3 py-3 text-lg"
                    value={deliveryAddress}
                    onChange={(event) => setDeliveryAddress(event.target.value)}
                  />
                </label>
              </div>
            )}
          </section>

          <section className="mx-3 mt-3 rounded-xl border border-[#E5E5E5] bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xl font-bold text-[#111111]">配送时间</p>
                <p className="mt-2 text-lg text-[#111111]">{deliverySlotLabel || "请选择"}</p>
              </div>
              <button
                type="button"
                className="shrink-0 rounded-xl border-2 border-[#E5E5E5] px-3 py-2 text-base text-emerald-800"
                onClick={() => setSlotExpanded((value) => !value)}
              >
                {slotExpanded ? "收起" : "改时间"}
              </button>
            </div>
            {slotExpanded && (
              <div className="mt-3 flex flex-col gap-2 border-t border-[#E5E5E5] pt-3">
                {(config?.slots ?? []).map((slot) => {
                  const active = deliverySlot === slot.slot_id;
                  return (
                    <button
                      key={slot.slot_id}
                      type="button"
                      onClick={() => {
                        setDeliverySlot(slot.slot_id);
                        setSlotExpanded(false);
                      }}
                      className={[
                        "rounded-xl border-2 px-4 py-3 text-left text-lg",
                        active
                          ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                          : "border-[#E5E5E5] bg-white text-[#111111]",
                      ].join(" ")}
                    >
                      {slot.label}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="mx-3 mt-3 rounded-xl border border-[#E5E5E5] bg-white p-4">
            <p className="text-xl font-bold text-[#111111]">
              商品 {selectedItems.length} 件
            </p>
            <ul className="mt-2 space-y-2">
              {selectedItems.map((product) => (
                <li key={product.product_id} className="text-lg text-[#111111]">
                  {product.product_name}
                  <span className="ml-2 text-[#333333]">{formatPriceYuan(product.price)}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="mx-3 mt-3 rounded-xl border border-[#E5E5E5] bg-white p-4">
            <div className="flex items-center justify-between">
              <p className="text-xl font-bold text-[#111111]">实付</p>
              <p className="text-2xl font-bold text-emerald-700">{formatPriceYuan(payable)}</p>
            </div>
            <button
              type="button"
              className="mt-2 text-base text-emerald-800"
              onClick={() => setDetailOpen((value) => !value)}
            >
              {detailOpen ? "收起明细" : "查看明细"}
            </button>
            {detailOpen && (
              <div className="mt-3 space-y-2 border-t border-[#E5E5E5] pt-3 text-base text-[#333333]">
                <div className="flex justify-between">
                  <span>商品合计</span>
                  <span>{formatPriceYuan(subtotal)}</span>
                </div>
                {promo.discount > 0 && (
                  <div className="flex justify-between text-emerald-800">
                    <span>{promo.activeTier?.label ?? "优惠"}</span>
                    <span>- {formatPriceYuan(promo.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>配送费</span>
                  <span>{deliveryFee > 0 ? formatPriceYuan(deliveryFee) : "免运费"}</span>
                </div>
              </div>
            )}
            {belowMin && config && (
              <p className="mt-3 text-base text-red-700">
                未满起送价 ¥{config.min_order}，请返回继续选购
              </p>
            )}
            <p className="mt-3 text-base text-[#666666]">
              试点环境为模拟支付；正式环境改为微信支付。优惠已自动使用最优惠方案。
            </p>
          </section>

          {error && (
            <p className="px-4 py-3 text-center text-lg text-red-700" role="alert">
              {error}
            </p>
          )}

          <div className="elder-home-footer">
            <button
              type="button"
              className="elder-btn-primary w-full rounded-xl px-4 py-3 text-lg font-semibold disabled:opacity-50"
              disabled={submitting || belowMin || !deliverySlot}
              onClick={() => void requestPay()}
            >
              {submitting ? "支付中…" : `听一遍并支付 ${formatPriceYuan(payable)}`}
            </button>
            <button
              type="button"
              className="elder-btn-secondary mt-2 flex min-h-[52px] w-full items-center justify-center rounded-xl text-lg"
              onClick={() => {
                trackEvent("elder_confirm_show", { scene: "phone" });
                setNotifyDone(false);
                setAssistOpen(true);
              }}
            >
              一键呼叫店员协助
            </button>
          </div>
        </div>
      </MpPage>
    </>
  );
}
