import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { LoadingState } from "../components/AsyncState";
import MpNavBar, { MpButton, MpCellGroup, MpFooterBar, MpPage } from "../components/mp";
import PostPurchaseFlowHint from "../components/postPurchase/PostPurchaseFlowHint";
import PostPurchaseStepBar from "../components/postPurchase/PostPurchaseStepBar";
import ProductPrice from "../components/ProductPrice";
import { useUser } from "../context/UserContext";
import type { Product, PurchaseCompleteResult } from "../types/api";
import { trackEvent } from "../utils/analytics";
import { formatPriceYuan, sumProductPrices } from "../utils/price";
import {
  setLastPurchaseContext,
  setLastSuggestions,
} from "../utils/storage";

function applyPostPurchase(
  postPurchase: PurchaseCompleteResult,
  productNames: string[],
  sourceType?: "delivery_order" | "pos_purchase",
  sourceRef?: string | null
) {
  setLastSuggestions(postPurchase.recipes);
  setLastPurchaseContext({
    completed_at: postPurchase.purchase_completed_at,
    product_ids: postPurchase.purchased_product_ids,
    product_names: productNames,
    recipe_count: postPurchase.recipes.length,
    recommendation_context: postPurchase.recommendation_context ?? null,
    source_ref: sourceRef ?? postPurchase.source_ref ?? null,
    source_type: sourceType ?? postPurchase.fulfillment_channel === "store_pos"
      ? "pos_purchase"
      : postPurchase.fulfillment_channel === "online_delivery"
        ? "delivery_order"
        : null,
    care_savings: postPurchase.care_savings ?? null,
    houning_closing_note: postPurchase.houning_closing_note ?? null,
  });
}

export default function StorePlanPage() {
  const navigate = useNavigate();
  const { user } = useUser();
  const userId = user?.user_id;

  const [products, setProducts] = useState<Product[]>([]);
  const [planIds, setPlanIds] = useState<string[]>([]);
  const [purchaseCompletedAt, setPurchaseCompletedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [simulating, setSimulating] = useState(false);
  const [devSimEnabled, setDevSimEnabled] = useState(false);
  const completedRef = useRef(false);

  const isDevClient = import.meta.env.DEV;

  const goRecommendations = useCallback(
    (
      postPurchase: PurchaseCompleteResult,
      productNames: string[],
      purchaseId?: string
    ) => {
      applyPostPurchase(
        postPurchase,
        productNames,
        "pos_purchase",
        purchaseId ?? postPurchase.source_ref ?? null
      );
      trackEvent("purchase_completed", {
        product_ids: postPurchase.purchased_product_ids,
        recipe_count_returned: postPurchase.recipes.length,
        fulfillment_channel: "store_pos",
      });
      navigate("/recommendations", {
        state: { justCompleted: true, promptShare: true },
      });
    },
    [navigate]
  );

  const load = useCallback(async () => {
    if (!userId) {
      return;
    }
    setLoading(true);
    try {
      const [catalog, plan] = await Promise.all([
        api.getProductCatalog(),
        api.getStorePlan(userId),
      ]);
      setProducts(catalog.groups.flatMap((group) => group.products));
      setPlanIds(plan.store_plan_product_ids);
      setPurchaseCompletedAt(plan.purchase_completed_at);

      if (
        plan.purchase_completed_at &&
        plan.post_purchase &&
        !completedRef.current
      ) {
        completedRef.current = true;
        goRecommendations(
          plan.post_purchase,
          plan.last_pos_purchase?.product_names ?? [],
          plan.last_pos_purchase?.purchase_id
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [userId, goRecommendations]);

  useEffect(() => {
    if (!isDevClient) {
      return;
    }
    void api.getStorePlanDevSimEnabled().then((result) => {
      setDevSimEnabled(result.enabled);
    }).catch(() => setDevSimEnabled(false));
  }, [isDevClient]);

  useEffect(() => {
    if (!userId) {
      return;
    }
    const timer = window.setInterval(() => {
      void api.getStorePlan(userId).then((plan) => {
        setPlanIds(plan.store_plan_product_ids);
        setPurchaseCompletedAt(plan.purchase_completed_at);
        if (
          plan.purchase_completed_at &&
          plan.post_purchase &&
          !completedRef.current
        ) {
          completedRef.current = true;
          goRecommendations(
            plan.post_purchase,
            plan.last_pos_purchase?.product_names ?? []
          );
        }
      }).catch(() => {});
    }, 8000);
    return () => window.clearInterval(timer);
  }, [userId, goRecommendations]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDevSimCheckout = async () => {
    if (!userId) {
      return;
    }
    setSimulating(true);
    setError(null);
    try {
      const result = await api.simulateStorePosCheckout(userId);
      completedRef.current = true;
      goRecommendations(result.post_purchase, result.purchase.product_names, result.purchase.purchase_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "模拟收银失败");
    } finally {
      setSimulating(false);
    }
  };

  if (!userId) {
    return (
      <MpPage>
        <MpNavBar title="到店清单" showBack />
        <p className="px-4 py-8 text-center text-wx-sm text-wx-secondary">用户未初始化</p>
      </MpPage>
    );
  }

  if (loading) {
    return (
      <MpPage>
        <MpNavBar title="到店清单" showBack />
        <LoadingState text="加载到店清单..." />
      </MpPage>
    );
  }

  const selectedItems = products.filter((product) => planIds.includes(product.product_id));
  const total = sumProductPrices(selectedItems);

  if (purchaseCompletedAt && planIds.length === 0) {
    return (
      <MpPage footerBar>
        <MpNavBar title="到店清单" subtitle="门店已结账" showBack />
        <div className="mx-3 mt-2">
          <PostPurchaseStepBar active="recipes" />
        </div>
        <PostPurchaseFlowHint
          step="recipes"
          message="收银台已回传小票，拿手菜推荐已就绪"
        />
        <MpFooterBar>
          <MpButton block onClick={() => navigate("/recommendations")}>
            查看拿手菜推荐 →
          </MpButton>
        </MpFooterBar>
      </MpPage>
    );
  }

  if (planIds.length === 0) {
    return (
      <MpPage>
        <MpNavBar title="到店清单" showBack />
        <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="text-wx text-wx-text">还没有到店清单</p>
          <p className="text-wx-sm text-wx-secondary">
            从做菜清单或分类页挑选，生成后带来门店对照选购
          </p>
          <Link to="/shopping-list" className="mp-btn-primary px-8">
            去做菜清单
          </Link>
        </div>
      </MpPage>
    );
  }

  return (
    <MpPage footerBar={devSimEnabled ? "double" : undefined}>
      <MpNavBar
        title="到店清单"
        subtitle={`${selectedItems.length} 件 · 参考 ${formatPriceYuan(total)}`}
        showBack
      />

      <div className="mx-3 mt-2 rounded-lg bg-[#f0f7ff] px-3 py-2 text-[11px] leading-relaxed text-[#1a4b8a] ring-1 ring-[#c8dff9]">
        请携带此清单到门店选购。结账时报会员手机号，收银后 APP 将自动推送拿手菜推荐。
        {!user?.pos_member_id && (
          <span className="mt-1 block text-wx-red">
            提示：请先在「我的」绑定超市会员卡（演示号 13800001234）
          </span>
        )}
      </div>

      {devSimEnabled && (
        <div className="mx-3 mt-2 rounded-lg border border-dashed border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
          开发演示：无需店长台，可一键模拟门店收银与小票回传（仅本地/非生产环境）。
        </div>
      )}

      <MpCellGroup>
        {selectedItems.map((product) => (
          <div key={product.product_id} className="mp-cell items-start py-3">
            <div className="min-w-0 flex-1">
              <div className="mp-cell-label">{product.product_name}</div>
              <div className="mt-1 text-wx-xs text-wx-secondary">{product.shelf_zone}</div>
              <div className="mt-1">
                <ProductPrice product={product} align="left" />
              </div>
            </div>
          </div>
        ))}
      </MpCellGroup>

      {error && <p className="px-4 py-2 text-center text-wx-sm text-wx-red">{error}</p>}

      <MpFooterBar>
        {devSimEnabled && (
          <MpButton
            block
            disabled={simulating || !user?.pos_member_id}
            onClick={() => void handleDevSimCheckout()}
          >
            {simulating ? "模拟收银中…" : "开发演示 · 一键模拟收银"}
          </MpButton>
        )}
        <MpButton variant="default" block onClick={() => navigate("/categories")}>
          继续逛分类
        </MpButton>
        {!devSimEnabled && (
          <p className="mt-2 text-center text-[10px] text-wx-secondary">
            等待门店收银回传小票…（约 8 秒自动刷新）
          </p>
        )}
      </MpFooterBar>
    </MpPage>
  );
}
