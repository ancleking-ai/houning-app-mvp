import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import { ErrorState } from "../components/AsyncState";
import ShoppingListCalculatingState, {
  SHOPPING_LIST_CALC_MIN_MS,
  delay,
} from "../components/ShoppingListCalculatingState";
import PostPurchaseFlowHint from "../components/postPurchase/PostPurchaseFlowHint";
import PostPurchaseStepBar from "../components/postPurchase/PostPurchaseStepBar";
import MpNavBar, { MpButton, MpCell, MpCellGroup, MpFooterBar, MpPage, MpPanel } from "../components/mp";
import ShelfZoneSection from "../components/ShelfZoneSection";
import ShoppingListCheckProgress from "../components/ShoppingListCheckProgress";
import ShoppingListSaleHint from "../components/ShoppingListSaleHint";
import { useCheckedShoppingItems } from "../hooks/useCheckedShoppingItems";
import { formatSaleUpdatedAtLabel, setCachedSaleUpdatedAtLabel } from "../utils/saleUpdatedAt";
import { useSelectedProducts } from "../hooks/useSelectedProducts";
import { useUser } from "../context/UserContext";
import { useSelectedRecipes } from "../hooks/useSelectedRecipes";
import type { ShoppingListResult } from "../types/api";
import { trackEvent } from "../utils/analytics";
import { formatPriceYuan, sumShoppingListItems } from "../utils/price";

export default function ShoppingListPage() {
  const navigate = useNavigate();
  const { user, familySize } = useUser();
  const { purchaseCompletedAt } = useSelectedProducts();
  const [searchParams] = useSearchParams();
  const viewingUserId = searchParams.get("for");
  const viewingName = searchParams.get("name");
  const isCareView = Boolean(viewingUserId && viewingUserId !== user?.user_id);
  const isPostPurchase = Boolean(purchaseCompletedAt) && !isCareView;
  const ownList = useSelectedRecipes();
  const [careRecipeIds, setCareRecipeIds] = useState<string[]>([]);
  const [careFamilySize, setCareFamilySize] = useState<number>(2);
  const [careLoading, setCareLoading] = useState(isCareView);

  const selectedRecipes = isCareView ? careRecipeIds : ownList.selectedRecipes;
  const effectiveFamilySize = isCareView ? careFamilySize : familySize;

  const [list, setList] = useState<ShoppingListResult | null>(null);
  const [recipeNames, setRecipeNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saleUpdatedAtLabel, setSaleUpdatedAtLabel] = useState<string | undefined>();

  const loadCareTarget = useCallback(async () => {
    if (!isCareView || !viewingUserId || !user) return;
    setCareLoading(true);
    setError(null);
    try {
      const [saved, memberUser] = await Promise.all([
        api.getSavedShoppingList(viewingUserId, user.user_id),
        api.getUser(viewingUserId),
      ]);
      setCareRecipeIds(saved.recipe_ids);
      setCareFamilySize(memberUser.family_size);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败，请重试");
    } finally {
      setCareLoading(false);
    }
  }, [isCareView, viewingUserId, user]);

  useEffect(() => {
    void loadCareTarget();
  }, [loadCareTarget]);

  const loadRecipeNames = useCallback(async (ids: string[]) => {
    const entries = await Promise.all(
      ids.map(async (id) => {
        try {
          const recipe = await api.getRecipe(id);
          return [id, recipe.recipe_name] as const;
        } catch {
          return [id, id] as const;
        }
      })
    );
    setRecipeNames(Object.fromEntries(entries));
  }, []);

  const generateList = useCallback(async () => {
    if (selectedRecipes.length === 0) {
      setList(null);
      return;
    }
    setLoading(true);
    setError(null);
    const startedAt = Date.now();
    try {
      const [result] = await Promise.all([
        api.generateShoppingList(selectedRecipes, effectiveFamilySize),
        loadRecipeNames(selectedRecipes),
      ]);
      const elapsed = Date.now() - startedAt;
      if (elapsed < SHOPPING_LIST_CALC_MIN_MS) {
        await delay(SHOPPING_LIST_CALC_MIN_MS - elapsed);
      }
      setList(result);
      trackEvent("shopping_list_generated", {
        recipe_count: selectedRecipes.length,
        item_count: result.groups.reduce((sum, group) => sum + group.items.length, 0),
        family_size: effectiveFamilySize,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败，请重试");
    } finally {
      setLoading(false);
    }
  }, [selectedRecipes, effectiveFamilySize, loadRecipeNames]);

  useEffect(() => {
    if (isCareView && careLoading) return;
    void generateList();
  }, [generateList, isCareView, careLoading]);

  const pageTitle = useMemo(() => {
    if (isCareView && viewingName) return `${viewingName}的清单`;
    return "做菜清单";
  }, [isCareView, viewingName]);

  const listTotal = useMemo(() => {
    if (!list) return 0;
    const items = list.groups.flatMap((group) => group.items);
    return sumShoppingListItems(items);
  }, [list]);

  const productIds = useMemo(() => {
    if (!list) return [];
    return list.groups.flatMap((group) => group.items.map((item) => item.product_id));
  }, [list]);

  const checkProgress = useCheckedShoppingItems(
    selectedRecipes,
    effectiveFamilySize,
    productIds,
    !isCareView
  );

  const saleItemCount = useMemo(() => {
    if (!list) return 0;
    return list.groups.reduce(
      (sum, group) => sum + group.items.filter((item) => item.is_on_sale).length,
      0
    );
  }, [list]);

  useEffect(() => {
    if (!list || saleItemCount === 0) {
      setSaleUpdatedAtLabel(undefined);
      return;
    }
    let cancelled = false;
    void api
      .getInventoryStatus()
      .then((status) => {
        const label = formatSaleUpdatedAtLabel(status.synced_at);
        setCachedSaleUpdatedAtLabel(label);
        if (!cancelled) {
          setSaleUpdatedAtLabel(label);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSaleUpdatedAtLabel(undefined);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [list, saleItemCount]);

  const navSubtitle = useMemo(() => {
    if (isPostPurchase && (loading || !list)) {
      return "第 4 步：按货架对照";
    }
    if (loading || !list) {
      return isCareView ? "远程查看（只读）" : "按货架分区，方便采购";
    }
    const base = `${effectiveFamilySize} 人 · 参考合计 ${formatPriceYuan(listTotal)}`;
    if (isPostPurchase) {
      return `${base} · 缺的食材可下次补购`;
    }
    return isCareView ? `${base} · 只读` : base;
  }, [loading, list, effectiveFamilySize, listTotal, isCareView, isPostPurchase]);

  const handleGoShopping = async () => {
    if (!list || !user?.user_id) {
      return;
    }
    const productIds = list.groups.flatMap((group) =>
      group.items.map((item) => item.product_id)
    );
    trackEvent("shopping_list_to_store", {
      product_count: productIds.length,
      product_ids: productIds,
    });
    try {
      await api.saveStorePlan(user.user_id, productIds);
      navigate("/store-plan");
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存到店清单失败");
    }
  };

  if (isCareView && careLoading) {
    return (
      <MpPage>
        <MpNavBar title={pageTitle} showBack />
        <ShoppingListCalculatingState message="正在加载清单..." />
      </MpPage>
    );
  }

  if (selectedRecipes.length === 0) {
    return (
      <MpPage>
        <MpNavBar title={pageTitle} />
        <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="text-wx text-wx-text">
            {isCareView
              ? "该成员还没有添加菜谱"
              : isPostPurchase
                ? "还没选今晚要做的菜"
                : "还没有添加菜谱"}
          </p>
          {(isPostPurchase || !isCareView) && (
            <p className="text-wx-sm text-wx-secondary">
              {isPostPurchase
                ? "回到拿手菜推荐，选菜并加入今晚菜单"
                : "先选菜谱，再生成按货架分区的采购清单"}
            </p>
          )}
          <Link
            to={isCareView ? "/settings" : isPostPurchase ? "/recommendations" : "/recipes"}
            className="mp-btn-primary px-8"
          >
            {isCareView ? "返回设置" : isPostPurchase ? "去选拿手菜" : "去选菜谱"}
          </Link>
          {!isCareView && !isPostPurchase && (
            <Link to="/" className="text-wx-sm text-pdd-red">
              或先去首页逛逛
            </Link>
          )}
        </div>
      </MpPage>
    );
  }

  return (
    <MpPage footerBar={!isCareView && Boolean(list) && !loading && !error}>
      <MpNavBar
        title={pageTitle}
        subtitle={navSubtitle}
        showBack={isCareView}
      />

      {isPostPurchase && (
        <>
          <div className="mx-3 mt-2">
            <PostPurchaseStepBar active="list" />
          </div>
          <PostPurchaseFlowHint step="list" />
        </>
      )}

      <MpCellGroup>
        <MpCell
          label={`${effectiveFamilySize} 人用餐`}
          extra={
            !isCareView ? (
              <span className="flex gap-3">
                <Link to="/settings" className="text-pdd-red">
                  修改
                </Link>
                <button type="button" onClick={() => ownList.clearRecipes()} className="text-wx-red">
                  清空
                </button>
              </span>
            ) : undefined
          }
        />
      </MpCellGroup>

      {selectedRecipes.length > 0 && (
        <MpPanel title="已选菜谱">
          <div className="flex flex-wrap gap-2 px-4 pb-3">
            {selectedRecipes.map((id) =>
              isCareView ? (
                <span key={id} className="mp-tag">
                  {recipeNames[id] ?? id}
                </span>
              ) : (
                <button
                  key={id}
                  type="button"
                  onClick={() => ownList.removeRecipe(id)}
                  className="mp-tag active:opacity-70"
                >
                  {recipeNames[id] ?? id} ×
                </button>
              )
            )}
          </div>
        </MpPanel>
      )}

      {!loading && !error && list && !isCareView && (
        <ShoppingListSaleHint
          saleItemCount={saleItemCount}
          updatedAtLabel={saleUpdatedAtLabel}
        />
      )}

      {!loading && !error && list && !isCareView && (
        <ShoppingListCheckProgress
          checkedCount={checkProgress.checkedCount}
          totalCount={checkProgress.totalCount}
          allChecked={checkProgress.allChecked}
          onClearChecked={checkProgress.clearChecked}
        />
      )}

      {loading && (
        <ShoppingListCalculatingState
          familySize={effectiveFamilySize}
          message={
            isCareView ? "正在加载清单..." : undefined
          }
        />
      )}
      {!loading && error && (
        <ErrorState message="加载失败，请重试" onRetry={() => void generateList()} />
      )}
      {!loading && !error && list && (
        <div>
          {list.groups.map((group) => (
            <ShelfZoneSection
              key={group.shelf_zone}
              shelfZone={group.shelf_zone}
              items={group.items}
              familySize={list.family_size}
              saleUpdatedAtLabel={saleUpdatedAtLabel}
              checkable={!isCareView}
              isChecked={checkProgress.isChecked}
              onToggleChecked={checkProgress.toggleChecked}
            />
          ))}
          <div className="mp-panel mx-3 mb-4 px-4 py-3">
            <div className="flex items-center justify-between text-wx">
              <span className="text-wx-secondary">参考合计</span>
              <span className="font-semibold text-wx-red">{formatPriceYuan(listTotal)}</span>
            </div>
            <p className="mt-1 text-wx-xs text-wx-secondary">
              {isPostPurchase
                ? "已买到的食材在菜谱详情中已标注；此处为完整清单，缺的下次补购即可"
                : "按用量与标价估算，实际以收银为准"}
            </p>
          </div>
        </div>
      )}

      {!isCareView && !loading && !error && list && (
        <MpFooterBar>
          <MpButton block onClick={() => void handleGoShopping()}>
            {isPostPurchase ? "补购缺的食材" : "按清单去店里买"}
          </MpButton>
          {isPostPurchase ? (
            <Link to="/recommendations" className="mp-btn-default mp-btn-block mt-2">
              返回拿手菜推荐
            </Link>
          ) : (
            <Link to="/store-plan" className="mp-btn-default mp-btn-block mt-2">
              查看到店清单
            </Link>
          )}
        </MpFooterBar>
      )}
    </MpPage>
  );
}
