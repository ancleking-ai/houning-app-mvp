import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { LoadingState } from "../components/AsyncState";
import { HealthPreferenceFilterBar } from "../components/HealthTagBadges";
import MpNavBar, { MpButton, MpPage } from "../components/mp";
import CareLoopHubCard from "../components/careLoop/CareLoopHubCard";
import AssistantPurchaseNudge from "../components/postPurchase/AssistantPurchaseNudge";
import FoodRemindersBanner from "../components/FoodRemindersBanner";
import HouningClosingNoteCard from "../components/postPurchase/HouningClosingNoteCard";
import PostPurchaseSuccessBanner from "../components/postPurchase/PostPurchaseSuccessBanner";
import PostPurchaseAssistantBar from "../components/postPurchase/PostPurchaseAssistantBar";
import PostPurchaseFlowHint from "../components/postPurchase/PostPurchaseFlowHint";
import PostPurchaseStepBar from "../components/postPurchase/PostPurchaseStepBar";
import FamilyProfileNudgeBanner from "../components/FamilyProfileNudgeBanner";
import RecipeCard from "../components/RecipeCard";
import RecommendationContextBanner from "../components/RecommendationContextBanner";
import StoreRecommendBanner from "../components/StoreRecommendBanner";
import { useSelectedProducts } from "../hooks/useSelectedProducts";
import { useSelectedRecipes } from "../hooks/useSelectedRecipes";
import { useUser } from "../context/UserContext";
import type { HouningClosingNote } from "../types/api";
import { dispatchOpenAssistant } from "../utils/assistantBridge";
import { schedulePostPurchaseAssistantPush, buildPostPurchaseAssistantNotify } from "../utils/postPurchaseAssistant";
import {
  clearLastPurchaseContext,
  getLastPurchaseContext,
  getLastSuggestions,
  isPlazaShareDismissed,
  markPlazaShareDismissed,
  markPostPurchaseAssistantPushed,
  setLastSuggestions,
  shouldPushPostPurchaseAssistant,
} from "../utils/storage";

interface RecommendationsRouteState {
  justCompleted?: boolean;
  promptShare?: boolean;
  recipeId?: string | null;
}

function isSamePurchaseSession(recordPurchasedAt: string, completedAt: string): boolean {
  const diff = Math.abs(
    new Date(recordPurchasedAt).getTime() - new Date(completedAt).getTime()
  );
  return diff < 5 * 60 * 1000;
}

export default function RecipeSuggestionsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, healthPreferences, isWechatLoggedIn } = useUser();
  const { purchaseCompletedAt, resetPurchase } = useSelectedProducts();
  const { selectedRecipes, addRecipe } = useSelectedRecipes();
  const [recipes, setRecipes] = useState(() => getLastSuggestions());
  const [recommendationContext, setRecommendationContext] = useState<string | null>(
    () => getLastPurchaseContext()?.recommendation_context ?? null
  );
  const [storeContext, setStoreContext] = useState<
    import("../types/api").StoreRecommendContext | null
  >(null);
  const [recipesLoading, setRecipesLoading] = useState(false);
  const [recipesError, setRecipesError] = useState<string | null>(null);
  const [onlyHealthMatch, setOnlyHealthMatch] = useState(false);
  const [showSharePrompt, setShowSharePrompt] = useState(false);
  const [addedTopRecipe, setAddedTopRecipe] = useState(false);
  const [showGuestNudge, setShowGuestNudge] = useState(false);
  const [foodReminderBatch, setFoodReminderBatch] = useState<
    import("../types/api").FoodReminderBatch | null
  >(null);

  const routeState = location.state as RecommendationsRouteState | null;
  const purchaseContext = getLastPurchaseContext();
  const [persistedClosingNote, setPersistedClosingNote] = useState<HouningClosingNote | null>(
    null
  );
  const [showPurchaseSuccess] = useState(
    () => Boolean((location.state as RecommendationsRouteState | null)?.justCompleted)
  );

  useEffect(() => {
    if (purchaseContext?.houning_closing_note) {
      setPersistedClosingNote(null);
      return;
    }
    if (!user?.user_id || !purchaseCompletedAt) {
      setPersistedClosingNote(null);
      return;
    }

    let cancelled = false;
    void api.getLatestClosingNote(user.user_id).then(({ record }) => {
      if (cancelled || !record) {
        return;
      }
      if (!isSamePurchaseSession(record.purchased_at, purchaseCompletedAt)) {
        return;
      }
      setPersistedClosingNote(record.closing_note);
    });

    return () => {
      cancelled = true;
    };
  }, [user?.user_id, purchaseCompletedAt, purchaseContext?.houning_closing_note]);

  const closingNoteBody =
    purchaseContext?.houning_closing_note?.full_text ?? persistedClosingNote?.full_text ?? null;

  const refreshFromApi = useCallback(async () => {
    const ctx = getLastPurchaseContext();
    if (!purchaseCompletedAt || !ctx?.product_ids.length) {
      return;
    }
    setRecipesLoading(true);
    setRecipesError(null);
    try {
      const { recipes: fresh, recommendation_context, store_context } =
        await api.getRecommendationsByProducts({
        product_ids: ctx.product_ids,
        limit: 6,
        user_id: user?.user_id,
        health_preferences: healthPreferences,
        health_boost: onlyHealthMatch && healthPreferences.length > 0,
      });
      if (fresh.length > 0) {
        setRecipes(fresh);
        setLastSuggestions(fresh);
      }
      setRecommendationContext(recommendation_context ?? null);
      setStoreContext(store_context ?? null);
    } catch (err) {
      setRecipesError(err instanceof Error ? err.message : "刷新推荐失败");
    } finally {
      setRecipesLoading(false);
    }
  }, [purchaseCompletedAt, healthPreferences, user?.user_id, onlyHealthMatch]);

  useEffect(() => {
    void refreshFromApi();
  }, [refreshFromApi]);

  useEffect(() => {
    if (!user?.user_id || !purchaseCompletedAt) {
      setFoodReminderBatch(null);
      return;
    }
    let cancelled = false;
    void api.getLatestFoodReminders(user.user_id).then((batch) => {
      if (!cancelled) {
        setFoodReminderBatch(batch);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user?.user_id, purchaseCompletedAt]);

  useEffect(() => {
    if (!routeState?.promptShare || !purchaseCompletedAt) {
      setShowSharePrompt(false);
      return;
    }
    if (isPlazaShareDismissed(purchaseCompletedAt)) {
      setShowSharePrompt(false);
      return;
    }
    setShowSharePrompt(true);
  }, [routeState?.promptShare, purchaseCompletedAt]);

  const clearedJustCompleted = useRef(false);

  useEffect(() => {
    if (clearedJustCompleted.current) {
      return;
    }
    if ((location.state as RecommendationsRouteState | null)?.justCompleted) {
      clearedJustCompleted.current = true;
      navigate(location.pathname, {
        replace: true,
        state: {
          promptShare: routeState?.promptShare,
          recipeId: routeState?.recipeId,
        },
      });
    }
  }, [location.pathname, location.state, navigate, routeState?.promptShare, routeState?.recipeId]);

  const shareRecipeId = routeState?.recipeId ?? recipes[0]?.recipe_id ?? null;
  const topRecipe = recipes[0] ?? null;

  const productCount =
    purchaseContext?.product_ids.length ?? purchaseContext?.product_names.length ?? 0;

  const assistantScheduledRef = useRef(false);

  useEffect(() => {
    if (!topRecipe || !purchaseCompletedAt || assistantScheduledRef.current) {
      return;
    }
    if (!shouldPushPostPurchaseAssistant(purchaseCompletedAt)) {
      return;
    }
    assistantScheduledRef.current = true;

    if (isWechatLoggedIn) {
      schedulePostPurchaseAssistantPush({
        completedAt: purchaseCompletedAt,
        recipeId: topRecipe.recipe_id,
        recipeName: topRecipe.recipe_name,
        match_count: topRecipe.match_count,
        coverage_ratio: topRecipe.coverage_ratio,
        main_match_count: topRecipe.main_match_count,
        main_total: topRecipe.main_total,
        missing_count: topRecipe.missing_count,
        missing_on_sale: topRecipe.missing_on_sale,
        productCount,
        isWechatLoggedIn: true,
      });
    } else {
      markPostPurchaseAssistantPushed(purchaseCompletedAt);
      setShowGuestNudge(true);
    }
  }, [topRecipe, purchaseCompletedAt, isWechatLoggedIn, productCount]);

  const dismissSharePrompt = () => {
    if (purchaseCompletedAt) {
      markPlazaShareDismissed(purchaseCompletedAt);
    }
    setShowSharePrompt(false);
  };

  const goShare = () => {
    dismissSharePrompt();
    const path = shareRecipeId
      ? `/plaza/publish?recipe_id=${encodeURIComponent(shareRecipeId)}`
      : "/plaza/publish";
    navigate(path);
  };

  const visibleRecipes = recipes;

  const handleNewTrip = async () => {
    await resetPurchase();
    clearLastPurchaseContext();
    setLastSuggestions([]);
    setRecipes([]);
    setOnlyHealthMatch(false);
    setShowSharePrompt(false);
    setShowGuestNudge(false);
    navigate("/");
  };

  const handleAddTopRecipe = () => {
    if (!topRecipe) {
      return;
    }
    addRecipe(topRecipe.recipe_id, { source: "post_purchase" });
    setAddedTopRecipe(true);
  };

  const openGuestAssistant = () => {
    if (!topRecipe) {
      return;
    }
    dispatchOpenAssistant(
      buildPostPurchaseAssistantNotify({
        recipeId: topRecipe.recipe_id,
        recipeName: topRecipe.recipe_name,
        productCount,
        match_count: topRecipe.match_count,
        coverage_ratio: topRecipe.coverage_ratio,
        main_match_count: topRecipe.main_match_count,
        main_total: topRecipe.main_total,
        missing_count: topRecipe.missing_count,
        missing_on_sale: topRecipe.missing_on_sale,
      })
    );
    setShowGuestNudge(false);
  };

  if (!purchaseCompletedAt && recipes.length === 0) {
    return (
      <MpPage>
        <MpNavBar title="购后推荐" />
        <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="text-wx text-wx-text">完成采购后，这里会推荐拿手菜</p>
          <p className="text-wx-sm text-wx-secondary">依据您刚买的商品匹配家常菜</p>
          <Link to="/recipes" className="mp-btn-default px-8">
            先选菜谱（购前）
          </Link>
          <Link to="/cart" className="mp-btn-primary px-8">
            去购物车结算
          </Link>
        </div>
      </MpPage>
    );
  }

  const productNames = purchaseContext?.product_names ?? [];

  return (
    <MpPage footerBar={Boolean(topRecipe)}>
      <MpNavBar
        title="购后推荐"
        subtitle={
          recipesLoading
            ? "正在刷新推荐…"
            : selectedRecipes.length > 0
              ? `已选 ${selectedRecipes.length} 道菜 · 可生成清单`
              : healthPreferences.length > 0
                ? `已按 ${healthPreferences.join("、")} 优先排序`
                : "第 2 步：选一道拿手菜"
        }
      />

      <div className="mx-3 mt-2">
        <PostPurchaseStepBar active="recipes" />
      </div>
      <PostPurchaseFlowHint step="recipes" />

      {(showPurchaseSuccess || purchaseContext) && (
        <PostPurchaseSuccessBanner
          productCount={productCount}
          recipeCount={recipes.length}
          productNames={productNames}
        />
      )}

      {closingNoteBody && (
        <HouningClosingNoteCard body={closingNoteBody} className="mx-3 mb-4" />
      )}

      <FoodRemindersBanner batch={foodReminderBatch} />

      <FamilyProfileNudgeBanner variant="postPurchase" />

      {(purchaseContext?.care_savings ||
        (user?.user_id && (purchaseCompletedAt || purchaseContext))) && (
        <CareLoopHubCard
          purchaseCredit={purchaseContext?.care_savings ?? null}
          sourceRef={purchaseContext?.source_ref}
          sourceType={purchaseContext?.source_type}
        />
      )}

      {purchaseCompletedAt && (
        <PostPurchaseAssistantBar
          recipeId={topRecipe?.recipe_id}
          recipeName={topRecipe?.recipe_name}
          productCount={productCount}
          coverage_ratio={topRecipe?.coverage_ratio}
          main_match_count={topRecipe?.main_match_count}
          main_total={topRecipe?.main_total}
          missing_count={topRecipe?.missing_count}
          missing_on_sale={topRecipe?.missing_on_sale}
          match_count={topRecipe?.match_count}
        />
      )}

      {recipesLoading && recipes.length === 0 && <LoadingState text="正在匹配拿手菜…" />}
      {recipesError && (
        <p className="mx-3 mt-2 text-center text-wx-xs text-wx-red">
          {recipesError}
          <button type="button" className="ml-2 text-pdd-red" onClick={() => void refreshFromApi()}>
            重试
          </button>
        </p>
      )}

      {recommendationContext && (
        <RecommendationContextBanner context={recommendationContext} />
      )}

      <StoreRecommendBanner context={storeContext} />

      {topRecipe && (
        <div className="mx-3 mt-3 space-y-2">
          <p className="text-center text-wx-xs text-wx-secondary">
            {topRecipe.coverage_ratio != null && topRecipe.coverage_ratio >= 60
              ? `推荐首选 · 备料 ${topRecipe.coverage_ratio}%`
              : "推荐首选 · 匹配度最高"}
          </p>
          <Link
            to={`/recipes/${topRecipe.recipe_id}`}
            state={{
              source: "post_purchase",
              matchCount: topRecipe.match_count,
              recommend_labels: topRecipe.recommend_labels,
            }}
            className="mp-btn-primary mp-btn-block"
          >
            查看做法：{topRecipe.recipe_name}
          </Link>
          {!selectedRecipes.includes(topRecipe.recipe_id) && !addedTopRecipe ? (
            <button
              type="button"
              onClick={handleAddTopRecipe}
              className="mp-btn-default mp-btn-block"
            >
              先加入今晚菜单（稍后再看做法）
            </button>
          ) : (
            <Link to="/shopping-list" className="mp-btn-primary mp-btn-block">
              生成做菜清单（{selectedRecipes.length} 道）→
            </Link>
          )}
        </div>
      )}

      {showSharePrompt && (
        <div className="mx-3 mt-3 rounded-xl bg-pdd-pink px-4 py-3 ring-1 ring-pdd-pink">
          <p className="text-sm font-medium text-pdd-red">做好了？晒到广场</p>
          <p className="mt-1 text-xs text-pdd-red/80">
            分享成品照片，全国会员都能看到并为你点赞
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={goShare}
              className="rounded-lg bg-pdd-red px-4 py-2 text-sm font-medium text-white"
            >
              去晒图
            </button>
            <button
              type="button"
              onClick={dismissSharePrompt}
              className="rounded-lg px-4 py-2 text-sm text-pdd-red"
            >
              稍后再说
            </button>
          </div>
        </div>
      )}

      <HealthPreferenceFilterBar
        enabled={onlyHealthMatch}
        onChange={setOnlyHealthMatch}
        preferences={healthPreferences}
        totalCount={recipes.length}
        visibleCount={visibleRecipes.length}
      />

      {healthPreferences.length === 0 && (
        <div className="mp-panel mx-3 mt-2 px-4 py-3">
          <p className="text-wx-sm text-wx-secondary">
            <Link to="/settings" className="mx-1 text-pdd-red">
              我的
            </Link>
            设置健康偏好后，可筛选更符合您需求的菜谱
          </p>
        </div>
      )}

      {onlyHealthMatch && visibleRecipes.length === 0 ? (
        <div className="px-4 py-8 text-center">
          <p className="text-wx-sm text-wx-secondary">
            当前推荐里没有符合「{healthPreferences.join("、")}」的菜谱
          </p>
          <button
            type="button"
            onClick={() => setOnlyHealthMatch(false)}
            className="mt-4 text-wx-sm text-pdd-red"
          >
            查看全部推荐
          </button>
        </div>
      ) : (
        <div className="pdd-recipe-grid">
          {visibleRecipes.map((recipe) => (
            <RecipeCard
              key={recipe.recipe_id}
              recipe={recipe}
              healthPreferences={healthPreferences}
              source="post_purchase"
              variant="grid"
            />
          ))}
        </div>
      )}

      <div className="space-y-2 px-3 py-4">
        {selectedRecipes.length > 0 ? (
          <>
            <Link to="/shopping-list" className="mp-btn-primary mp-btn-block">
              生成做菜清单（{selectedRecipes.length} 道）→
            </Link>
            <p className="text-center text-wx-xs text-wx-secondary">
              清单会标注您已买到的食材，缺的下次补购即可
            </p>
          </>
        ) : (
          <p className="text-center text-wx-xs text-wx-secondary">
            点击上方卡片或「查看做法」选菜，再加入今晚菜单
          </p>
        )}
        <MpButton variant="default" block onClick={() => void handleNewTrip()}>
          开始新一轮采购
        </MpButton>
      </div>

      {showGuestNudge && topRecipe && !isWechatLoggedIn && (
        <AssistantPurchaseNudge
          recipeId={topRecipe.recipe_id}
          recipeName={topRecipe.recipe_name}
          coverage_ratio={topRecipe.coverage_ratio}
          main_match_count={topRecipe.main_match_count}
          main_total={topRecipe.main_total}
          missing_count={topRecipe.missing_count}
          missing_on_sale={topRecipe.missing_on_sale}
          match_count={topRecipe.match_count}
          onOpenAssistant={openGuestAssistant}
          onDismiss={() => setShowGuestNudge(false)}
        />
      )}
    </MpPage>
  );
}
