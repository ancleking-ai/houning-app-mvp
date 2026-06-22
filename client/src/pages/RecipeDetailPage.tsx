import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ApiError, api } from "../api/client";
import { ErrorState, LoadingState } from "../components/AsyncState";
import HealthTagBadges, { HealthMatchHint } from "../components/HealthTagBadges";
import PostPurchaseFlowHint from "../components/postPurchase/PostPurchaseFlowHint";
import PostPurchaseStepBar from "../components/postPurchase/PostPurchaseStepBar";
import PostPurchaseAssistantBar from "../components/postPurchase/PostPurchaseAssistantBar";
import RecipeRecommendLabels from "../components/RecipeRecommendLabels";
import MpNavBar, { MpButton, MpCellGroup, MpFooterBar, MpPage, MpPanel } from "../components/mp";
import RecipeImage from "../components/RecipeImage";
import { useSelectedRecipes } from "../hooks/useSelectedRecipes";
import { useUser } from "../context/UserContext";
import type { RecipeDetail } from "../types/api";
import { trackEvent } from "../utils/analytics";
import { formatCategoryTags, getLastPurchaseContext, parseSteps } from "../utils/storage";

type RecipeSource = "browse" | "post_purchase" | "quick_dishes";

interface RecipeDetailRouteState {
  source?: RecipeSource;
  matchCount?: number;
  recommend_labels?: string[];
}

export default function RecipeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const routeState = (location.state as RecipeDetailRouteState | null) ?? {};
  const source = routeState.source ?? "browse";
  const matchCount = routeState.matchCount;
  const recommendLabels = routeState.recommend_labels;
  const isPostPurchase = source === "post_purchase";
  const { healthPreferences } = useUser();
  const { addRecipe, selectedRecipes } = useSelectedRecipes();
  const [recipe, setRecipe] = useState<RecipeDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justAdded, setJustAdded] = useState(false);

  const purchasedProductIds = useMemo(() => {
    const context = getLastPurchaseContext();
    return new Set(context?.product_ids ?? []);
  }, []);

  const load = useCallback(async () => {
    if (!id) {
      return;
    }
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      setRecipe(await api.getRecipe(id));
      trackEvent("recipe_viewed", { recipe_id: id, source });
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setNotFound(true);
      } else {
        setError(err instanceof Error ? err.message : "加载失败，请重试");
      }
    } finally {
      setLoading(false);
    }
  }, [id, source]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = () => {
    if (!id) {
      return;
    }
    addRecipe(id, { source });
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 2000);
  };

  const isAdded = id ? selectedRecipes.includes(id) : false;
  const buttonLabel =
    justAdded || isAdded
      ? "已加入今晚菜单"
      : isPostPurchase
        ? "加入今晚菜单"
        : "加入做菜清单";

  if (loading) {
    return (
      <MpPage>
        <MpNavBar title="菜谱详情" showBack />
        <LoadingState text="正在加载菜谱..." />
      </MpPage>
    );
  }

  if (notFound) {
    return (
      <MpPage>
        <MpNavBar title="菜谱详情" showBack />
        <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="text-wx text-wx-text">菜谱不存在</p>
          <Link to="/" className="mp-btn-primary px-8">
            返回首页
          </Link>
        </div>
      </MpPage>
    );
  }

  if (error || !recipe) {
    return (
      <MpPage>
        <MpNavBar title="菜谱详情" showBack />
        <ErrorState message="加载失败，请重试" onRetry={() => void load()} />
      </MpPage>
    );
  }

  const steps = parseSteps(recipe.steps);
  const ownedIngredientCount = recipe.ingredients.filter((item) =>
    purchasedProductIds.has(item.product_id)
  ).length;

  return (
    <MpPage
      footerBar={
        isPostPurchase
          ? isAdded || justAdded
            ? "dock-double"
            : "dock"
          : isAdded || justAdded
            ? "dock-double"
            : "dock"
      }
    >
      <MpNavBar
        title={recipe.recipe_name}
        subtitle={isPostPurchase ? "第 3 步：看做法" : undefined}
        showBack
        onBack={() => navigate(-1)}
      />

      {isPostPurchase && (
        <div className="mx-3 mt-2 space-y-2">
          <PostPurchaseStepBar active="detail" />
          <PostPurchaseFlowHint step="detail" />
          <div className="pdd-post-detail-banner">
            {matchCount != null && matchCount > 0 ? (
              <p>
                您已买到 {matchCount} 样本菜所需食材
                {ownedIngredientCount > 0 && `（清单中已标注 ${ownedIngredientCount} 样）`}
              </p>
            ) : (
              <p>根据本次采购为您推荐，按步骤跟做即可</p>
            )}
          </div>
          <PostPurchaseAssistantBar
            recipeId={recipe.recipe_id}
            recipeName={recipe.recipe_name}
          />
        </div>
      )}

      <div className="aspect-[4/3] w-full overflow-hidden bg-gray-100">
        <RecipeImage recipe={recipe} className="h-full w-full" />
      </div>

      <MpPanel className="px-4 py-3">
        <p className="text-wx-sm text-wx-secondary">{formatCategoryTags(recipe.category_tags)}</p>
        <div className="mt-2 flex flex-wrap gap-3 text-wx-sm text-wx-secondary">
          {recipe.cooking_time_minutes != null && <span>{recipe.cooking_time_minutes} 分钟</span>}
          {recipe.difficulty && <span>{recipe.difficulty}</span>}
          <span>{recipe.base_servings} 人份</span>
        </div>
        <div className="mt-3">
          <p className="mb-1.5 text-wx-xs text-wx-secondary">健康标签</p>
          <HealthTagBadges
            healthTagsRaw={recipe.health_tags}
            userPreferences={healthPreferences}
            size="md"
          />
          <HealthMatchHint
            healthTagsRaw={recipe.health_tags}
            userPreferences={healthPreferences}
          />
        </div>
        {recommendLabels && recommendLabels.length > 0 && (
          <div className="mt-3">
            <p className="mb-1.5 text-wx-xs text-wx-secondary">推荐理由</p>
            <RecipeRecommendLabels labels={recommendLabels} />
          </div>
        )}
      </MpPanel>

      {isPostPurchase && recipe.ingredients.length > 0 && (
        <MpPanel title="本菜食材">
          <MpCellGroup>
            {recipe.ingredients.map((item) => {
              const owned = purchasedProductIds.has(item.product_id);
              return (
                <div key={item.product_id} className="mp-cell items-start py-2.5">
                  <span
                    className={[
                      "min-w-0 flex-1 text-wx-sm",
                      owned ? "pdd-post-ingredient-owned font-medium text-pdd-red" : "text-wx-text",
                    ].join(" ")}
                  >
                    {item.product_name}
                    {owned && " · 已买到"}
                  </span>
                  <span className="ml-2 shrink-0 text-wx-xs text-wx-secondary">
                    {item.quantity_per_base_serving}
                    {item.unit}
                  </span>
                </div>
              );
            })}
          </MpCellGroup>
        </MpPanel>
      )}

      <MpPanel title="做法步骤">
        <MpCellGroup>
          {steps.map((step, index) => (
            <div key={index} className="mp-cell items-start">
              <span className="mr-3 shrink-0 font-medium text-pdd-red">{index + 1}.</span>
              <span className="min-w-0 flex-1 leading-relaxed text-wx-text">{step}</span>
            </div>
          ))}
        </MpCellGroup>
      </MpPanel>

      <MpFooterBar stackOnNav={false}>
        {isPostPurchase && (justAdded || isAdded) ? (
          <>
            <Link to="/shopping-list" className="mp-btn-primary mp-btn-block">
              查看做菜清单 →
            </Link>
            <Link to="/recommendations" className="mp-btn-default mp-btn-block mt-2">
              返回拿手菜推荐
            </Link>
            <Link
              to={`/plaza/publish?recipe_id=${encodeURIComponent(id!)}`}
              className="mp-btn-default mp-btn-block mt-2"
            >
              做好了，去晒图
            </Link>
          </>
        ) : (
          <>
            <MpButton block onClick={handleAdd}>
              {buttonLabel}
            </MpButton>
            {isPostPurchase ? (
              <Link to="/recommendations" className="mp-btn-default mp-btn-block mt-2">
                返回拿手菜推荐
              </Link>
            ) : (
              (justAdded || isAdded) && (
                <Link to="/shopping-list" className="mp-btn-default mp-btn-block mt-2">
                  查看做菜清单
                </Link>
              )
            )}
          </>
        )}
      </MpFooterBar>
    </MpPage>
  );
}
