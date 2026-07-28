import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../../api/client";
import { ErrorState, LoadingState } from "../../components/AsyncState";
import ElderConfirmDialog from "../../components/elder/ElderConfirmDialog";
import MpNavBar, { MpPage } from "../../components/mp";
import { useSelectedProducts } from "../../hooks/useSelectedProducts";
import type { Product } from "../../types/api";
import { trackEvent } from "../../utils/analytics";
import { speakElderFeedback } from "../../utils/elderFeedbackScripts";
import { formatPriceYuan, sumProductPrices } from "../../utils/price";
import { calcSpendPromotion } from "../../utils/promotions";

type PendingConfirm =
  | { scene: "remove"; product: Product }
  | { scene: "checkout" }
  | null;

export default function ElderCartPage() {
  const navigate = useNavigate();
  const { selectedProducts, toggleProduct, syncReady } = useSelectedProducts();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [minOrder, setMinOrder] = useState(29);
  const [pending, setPending] = useState<PendingConfirm>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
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

  const selectedItems = useMemo(
    () => products.filter((product) => selectedProducts.includes(product.product_id)),
    [products, selectedProducts]
  );

  const total = sumProductPrices(selectedItems);
  const promo = calcSpendPromotion(total);
  const belowMin = total < minOrder;

  const openRemoveConfirm = (product: Product) => {
    trackEvent("elder_confirm_show", { scene: "remove" });
    setPending({ scene: "remove", product });
  };

  const openCheckoutConfirm = () => {
    if (belowMin) {
      return;
    }
    trackEvent("elder_confirm_show", { scene: "checkout" });
    setPending({ scene: "checkout" });
  };

  if (!syncReady || loading) {
    return (
      <MpPage>
        <MpNavBar title="清单" subtitle="确认要买的东西" />
        <LoadingState text="加载清单…" />
      </MpPage>
    );
  }

  if (selectedProducts.length === 0) {
    return (
      <MpPage>
        <MpNavBar title="清单" subtitle="还没有选商品" />
        <div className="flex min-h-[40vh] flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="text-lg text-[#111111]">清单还是空的</p>
          <p className="text-base text-[#333333]">请回首页点常买清单里的「加一个」</p>
          <Link
            to="/"
            className="elder-btn-primary inline-flex min-w-[10rem] items-center justify-center rounded-xl px-6 py-3 text-lg"
          >
            回首页选商品
          </Link>
        </div>
      </MpPage>
    );
  }

  const pendingDialog =
    pending?.scene === "remove"
      ? {
          title: "从清单移除？",
          summary: `要把「${pending.product.product_name}」从清单移除吗？`,
          primaryLabel: "是，移除",
          onConfirm: () => {
            trackEvent("elder_confirm_yes", { scene: "remove" });
            toggleProduct(pending.product.product_id);
            speakElderFeedback("cart_remove", { name: pending.product.product_name });
            setPending(null);
          },
        }
      : pending?.scene === "checkout"
        ? {
            title: "确认下单？",
            summary: `共 ${selectedItems.length} 件，实付 ${formatPriceYuan(promo.payable)}，要去确认地址并支付吗？`,
            primaryLabel: "是，去下单",
            onConfirm: () => {
              trackEvent("elder_confirm_yes", { scene: "checkout" });
              setPending(null);
              navigate("/checkout");
            },
          }
        : null;

  return (
    <>
      {pendingDialog && (
        <ElderConfirmDialog
          open
          title={pendingDialog.title}
          summary={pendingDialog.summary}
          primaryLabel={pendingDialog.primaryLabel}
          onConfirm={pendingDialog.onConfirm}
          onCancel={() => {
            trackEvent("elder_confirm_no", {
              scene: pending?.scene === "checkout" ? "checkout" : "remove",
            });
            setPending(null);
          }}
        />
      )}

      <MpPage>
        <div className="pb-safe-elder-home">
          <MpNavBar
            title="清单"
            subtitle={`共 ${selectedItems.length} 件 · 实付 ${formatPriceYuan(promo.payable)}`}
          />

          {error && <ErrorState message={error} onRetry={() => void load()} />}

          <div className="mx-3 mt-3 overflow-hidden rounded-xl border border-[#E5E5E5] bg-white">
            {selectedItems.map((product) => (
              <div
                key={product.product_id}
                className="flex items-center gap-3 border-b border-[#E5E5E5] px-3 py-3 last:border-b-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-semibold text-[#111111]">{product.product_name}</p>
                  <p className="mt-1 text-base text-[#333333]">{formatPriceYuan(product.price)}</p>
                </div>
                <button
                  type="button"
                  className="elder-btn-secondary shrink-0 rounded-xl px-3 py-2 text-base"
                  onClick={() => openRemoveConfirm(product)}
                >
                  移除
                </button>
              </div>
            ))}
          </div>

          {belowMin && (
            <p className="mx-3 mt-3 text-base text-red-700">
              未满起送价 ¥{minOrder}，请回首页继续选商品
            </p>
          )}

          <div className="elder-home-footer">
            <button
              type="button"
              className="elder-btn-primary w-full rounded-xl px-4 py-3 text-lg font-semibold disabled:opacity-50"
              disabled={belowMin}
              onClick={openCheckoutConfirm}
            >
              确认下单（{formatPriceYuan(promo.payable)}）
            </button>
            <Link
              to="/"
              className="elder-btn-secondary mt-2 flex min-h-[52px] items-center justify-center rounded-xl text-lg"
            >
              继续选购
            </Link>
          </div>
        </div>
      </MpPage>
    </>
  );
}
