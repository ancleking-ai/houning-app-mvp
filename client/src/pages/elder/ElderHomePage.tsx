import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../api/client";
import { ErrorState, LoadingState } from "../../components/AsyncState";
import ElderConfirmDialog from "../../components/elder/ElderConfirmDialog";
import { useAssistant } from "../../context/AssistantContext";
import { useSelectedProducts } from "../../hooks/useSelectedProducts";
import { useUser } from "../../context/UserContext";
import {
  ELDER_PAYMENT_SAFETY_HINT,
  ELDER_STORE_NAME,
} from "../../constants/elderMode";
import type { FoodReminder, FrequentProduct } from "../../types/api";
import { trackEvent } from "../../utils/analytics";
import { speakElderFeedback } from "../../utils/elderFeedbackScripts";
import { buildElderSaltSoftTip } from "../../utils/elderHealthSoftTip";
import { formatPriceYuan } from "../../utils/price";
import { MpPage } from "../../components/mp";

function productEmoji(_productId: string): string {
  return "🛒";
}

interface ElderFrequentRowProps {
  product: FrequentProduct;
  selected: boolean;
  onAdd: (product: FrequentProduct) => void;
}

function ElderFrequentRow({ product, selected, onAdd }: ElderFrequentRowProps) {
  return (
    <div className="elder-frequent-row">
      <div className="elder-frequent-row-media" aria-hidden>
        {product.image_url ? (
          <img src={product.image_url} alt="" className="h-full w-full object-contain" />
        ) : (
          <span className="text-3xl">{productEmoji(product.product_id)}</span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-lg font-semibold leading-snug text-[#111111]">
          {product.product_name}
        </p>
        <p className="mt-1 text-base text-[#333333]">
          {formatPriceYuan(product.unit_price)}
          {product.is_pinned && product.source === "store_recommended" && (
            <span className="ml-2 text-emerald-700">店长推荐</span>
          )}
        </p>
      </div>
      <button
        type="button"
        className={
          selected
            ? "elder-frequent-add-btn elder-frequent-add-btn-selected"
            : "elder-frequent-add-btn"
        }
        onClick={() => onAdd(product)}
      >
        {selected ? "已在清单" : "加一个"}
      </button>
    </div>
  );
}

export default function ElderHomePage() {
  const navigate = useNavigate();
  const { user, healthPreferences } = useUser();
  const { openAssistantWithPrompt } = useAssistant();
  const { selectedProducts, toggleProduct } = useSelectedProducts();
  const [products, setProducts] = useState<FrequentProduct[]>([]);
  const [sourceSummary, setSourceSummary] = useState<string>("store_recommended");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [safetyHint, setSafetyHint] = useState(ELDER_PAYMENT_SAFETY_HINT);
  const [pendingAdd, setPendingAdd] = useState<FrequentProduct | null>(null);
  const [replenish, setReplenish] = useState<FoodReminder[]>([]);

  const load = useCallback(async () => {
    if (!user?.user_id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [frequent, config, replenishData] = await Promise.all([
        api.getFrequentProducts(user.user_id),
        api.getElderModeConfig().catch(() => null),
        api.getReplenishReminders(user.user_id).catch(() => ({ reminders: [] })),
      ]);
      setProducts(frequent.products);
      setSourceSummary(frequent.source_summary);
      setReplenish(replenishData.reminders.slice(0, 2));
      if (config?.payment_safety_hint) {
        setSafetyHint(config.payment_safety_hint);
      }
      trackEvent("elder_home_view", {
        frequent_count: frequent.products.length,
        source_summary: frequent.source_summary,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败，请重试");
    } finally {
      setLoading(false);
    }
  }, [user?.user_id]);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedSet = useMemo(() => new Set(selectedProducts), [selectedProducts]);

  const cartTotal = useMemo(() => {
    const priceById = new Map(products.map((item) => [item.product_id, item.unit_price]));
    return selectedProducts.reduce(
      (sum, productId) => sum + (priceById.get(productId) ?? 0),
      0
    );
  }, [products, selectedProducts]);

  const softTip = useMemo(() => {
    if (!pendingAdd) {
      return null;
    }
    return buildElderSaltSoftTip({
      product_name: pendingAdd.product_name,
      health_preferences: healthPreferences,
    });
  }, [pendingAdd, healthPreferences]);

  const handleAdd = (product: FrequentProduct) => {
    trackEvent("elder_frequent_add_tap", { product_id: product.product_id });
    if (selectedSet.has(product.product_id)) {
      return;
    }
    trackEvent("elder_confirm_show", { scene: "add" });
    setPendingAdd(product);
  };

  const confirmAdd = () => {
    if (!pendingAdd) {
      return;
    }
    trackEvent("elder_confirm_yes", { scene: "add" });
    toggleProduct(pendingAdd.product_id);
    speakElderFeedback("cart_add", { name: pendingAdd.product_name });
    setPendingAdd(null);
  };

  const swapToLowSalt = () => {
    if (!pendingAdd || !softTip?.alt_product_id) {
      return;
    }
    const alt = products.find((item) => item.product_id === softTip.alt_product_id);
    if (alt) {
      setPendingAdd(alt);
      return;
    }
    // 备选不在常买列表时，仍加入目标 SKU（若目录有价则用提示名）
    setPendingAdd({
      product_id: softTip.alt_product_id,
      product_name: softTip.alt_label ?? softTip.alt_product_id,
      unit_price: 0,
      image_url: null,
      purchase_count: 0,
      is_pinned: false,
      source: "store_recommended",
    });
  };

  const addReplenishItem = (reminder: FoodReminder) => {
    const match = products.find((item) => item.product_id === reminder.product_id);
    if (match) {
      handleAdd(match);
      return;
    }
    handleAdd({
      product_id: reminder.product_id,
      product_name: reminder.product_name,
      unit_price: 0,
      image_url: null,
      purchase_count: 0,
      is_pinned: false,
      source: "history",
    });
  };

  const itemCount = selectedProducts.length;
  const confirmSummary = pendingAdd
    ? softTip
      ? `要把「${pendingAdd.product_name}」加入清单吗？\n\n${softTip.message}`
      : `要把「${pendingAdd.product_name}」加入清单吗？`
    : "";

  return (
    <MpPage>
      <ElderConfirmDialog
        open={pendingAdd != null}
        title="加入清单？"
        summary={confirmSummary}
        primaryLabel="是，加入"
        extraLabel={
          softTip?.alt_label ? `换成：${softTip.alt_label}` : undefined
        }
        onExtra={softTip?.alt_product_id ? swapToLowSalt : undefined}
        onConfirm={confirmAdd}
        onCancel={() => {
          trackEvent("elder_confirm_no", { scene: "add" });
          setPendingAdd(null);
        }}
      />

      <div className="elder-home pb-safe-elder-home">
        <header className="elder-home-header">
          <h1 className="text-2xl font-bold text-[#111111]">{ELDER_STORE_NAME}</h1>
          <span className="elder-home-mode-tag">长辈模式</span>
        </header>

        <p className="elder-home-safety">{safetyHint}</p>

        {replenish.length > 0 && (
          <section className="mx-3 mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <h2 className="text-xl font-bold text-[#111111]">补货提醒</h2>
            {replenish.map((item) => (
              <div key={item.reminder_id} className="mt-3 border-t border-emerald-100 pt-3 first:border-t-0 first:pt-0">
                <p className="text-lg text-[#111111]">{item.body}</p>
                <button
                  type="button"
                  className="elder-frequent-add-btn mt-2"
                  onClick={() => addReplenishItem(item)}
                >
                  现在下单这件
                </button>
              </div>
            ))}
          </section>
        )}

        <section className="mx-3 mt-4">
          <h2 className="text-xl font-bold text-[#111111]">常买清单</h2>
          <p className="mt-1 text-base text-[#333333]">
            {sourceSummary === "store_recommended"
              ? "这些是店长帮您选的常买；买过几次后会自动排在前面"
              : "根据您最近买过的东西整理，点一下就能加入清单"}
          </p>
        </section>

        {loading && <LoadingState text="加载常买清单…" />}
        {error && <ErrorState message={error} onRetry={() => void load()} />}

        {!loading && !error && products.length === 0 && (
          <p className="px-4 py-8 text-center text-lg text-[#333333]">
            暂时没有常买商品，请点下方「呼叫店员」帮忙
          </p>
        )}

        {!loading && !error && products.length > 0 && (
          <div className="mx-3 mt-3 overflow-hidden rounded-xl border border-[#E5E5E5] bg-[#F7F7F7]">
            {products.map((product) => (
              <ElderFrequentRow
                key={product.product_id}
                product={product}
                selected={selectedSet.has(product.product_id)}
                onAdd={handleAdd}
              />
            ))}
          </div>
        )}

        <div className="elder-home-footer">
          <button
            type="button"
            className="elder-home-voice-btn"
            onClick={() => openAssistantWithPrompt("买上次买的")}
          >
            <span aria-hidden>🎤</span>
            <span>说出你要买的东西</span>
          </button>
          <button
            type="button"
            className="elder-btn-primary w-full rounded-xl px-4 py-3 text-lg font-semibold disabled:opacity-50"
            disabled={itemCount === 0}
            onClick={() => navigate("/cart")}
          >
            {itemCount > 0
              ? `去结算（共 ${itemCount} 件 · ${formatPriceYuan(cartTotal)}）`
              : "去结算（请先选商品）"}
          </button>
        </div>
      </div>
    </MpPage>
  );
}
