import { useCallback, useEffect, useState } from "react";

import { Link, useNavigate } from "react-router-dom";

import { api } from "../api/client";

import { ErrorState, RecipeListSkeleton } from "../components/AsyncState";

import FamilyProfileNudgeBanner from "../components/FamilyProfileNudgeBanner";

import { HealthPreferenceFilterBar } from "../components/HealthTagBadges";

import MpNavBar, { MpButton, MpCell, MpCellGroup, MpPage, MpPanel } from "../components/mp";

import RecipeCard from "../components/RecipeCard";

import RecommendationContextBanner from "../components/RecommendationContextBanner";

import StoreRecommendBanner from "../components/StoreRecommendBanner";

import { useUser } from "../context/UserContext";

import { useSelectedRecipes } from "../hooks/useSelectedRecipes";

import type { RecipeSummary, StoreRecommendContext } from "../types/api";

import { setCachedSaleUpdatedAtLabel } from "../utils/saleUpdatedAt";



export default function RecipeBrowsePage() {

  const navigate = useNavigate();

  const { user, healthPreferences } = useUser();

  const { selectedRecipes } = useSelectedRecipes();

  const [recipes, setRecipes] = useState<RecipeSummary[]>([]);

  const [recommendationContext, setRecommendationContext] = useState<string | null>(null);
  const [storeContext, setStoreContext] = useState<StoreRecommendContext | null>(null);
  const [saleUpdatedAtLabel, setSaleUpdatedAtLabel] = useState<string | undefined>();

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState<string | null>(null);

  const [onlyHealthMatch, setOnlyHealthMatch] = useState(false);



  const load = useCallback(async () => {

    setLoading(true);

    setError(null);

    try {

      const data = await api.getRecommendations(12, user?.user_id, {
        health_boost: onlyHealthMatch && healthPreferences.length > 0,
      });

      setRecipes(data.recipes);

      setRecommendationContext(data.recommendation_context ?? null);

      setStoreContext(data.store_context ?? null);

      setSaleUpdatedAtLabel(data.sale_updated_at);

      if (data.sale_updated_at) {

        setCachedSaleUpdatedAtLabel(data.sale_updated_at);

      }

    } catch (err) {

      setError(err instanceof Error ? err.message : "加载失败，请重试");

    } finally {

      setLoading(false);

    }

  }, [user?.user_id, onlyHealthMatch, healthPreferences.length]);



  useEffect(() => {

    void load();

  }, [load]);



  return (

    <MpPage>

      <MpNavBar title="选菜谱" subtitle="先定做什么，再生成采购清单" />



      <MpPanel className="px-4 py-3">

        <p className="text-wx-sm text-wx-secondary">购前路径：选菜谱 → 加入清单 → 按货架采购 → 完成采购后可看购后推荐</p>

        {selectedRecipes.length > 0 && (

          <Link to="/shopping-list" className="mt-3 inline-block text-wx-sm text-pdd-red">

            已选 {selectedRecipes.length} 道菜，查看清单 →

          </Link>

        )}

      </MpPanel>



      <FamilyProfileNudgeBanner variant="home" />



      <RecommendationContextBanner context={recommendationContext} />

      <StoreRecommendBanner context={storeContext} />



      <MpCellGroup>

        <MpCell

          label="一周饮食计划"

          desc="省时 / 健康 / 孩子爱吃，7 天晚餐一键排餐"

          arrow

          onClick={() => navigate("/meal-plan")}

        />

        <MpCell

          label="快手菜专区"

          desc="预制菜、半成品，省时省力"

          arrow

          onClick={() => navigate("/quick-dishes")}

        />

      </MpCellGroup>



      <HealthPreferenceFilterBar

        enabled={onlyHealthMatch}

        onChange={setOnlyHealthMatch}

        preferences={healthPreferences}

        totalCount={recipes.length}

        visibleCount={recipes.length}

      />



      {healthPreferences.length === 0 && !recommendationContext && (

        <div className="mp-panel px-4 py-3">

          <p className="text-wx-sm text-wx-secondary">

            <Link to="/settings/family-members" className="mx-1 text-pdd-red">

              完善家庭档案

            </Link>

            或

            <Link to="/settings" className="mx-1 text-pdd-red">

              我的

            </Link>

            设置健康偏好，推荐会更贴合全家需求

          </p>

        </div>

      )}



      {loading && <RecipeListSkeleton count={4} />}

      {!loading && error && (

        <ErrorState message="加载失败，请重试" onRetry={() => void load()} />

      )}



      {!loading && !error && (

        <>

          {onlyHealthMatch && recipes.length === 0 ? (

            <div className="px-4 py-8 text-center">

              <p className="text-wx-sm text-wx-secondary">

                当前没有符合「{healthPreferences.join("、")}」的菜谱

              </p>

              <button

                type="button"

                onClick={() => setOnlyHealthMatch(false)}

                className="mt-4 text-wx-sm text-pdd-red"

              >

                查看全部

              </button>

            </div>

          ) : (

            <div className="pdd-recipe-grid">

              {recipes.map((recipe) => (

                <RecipeCard

                  key={recipe.recipe_id}

                  recipe={recipe}

                  healthPreferences={healthPreferences}

                  source="browse"

                  variant="grid"

                  saleUpdatedAtLabel={saleUpdatedAtLabel}

                />

              ))}

            </div>

          )}



          <div className="space-y-2 px-3 py-4">

            <Link

              to="/shopping-list"

              className={[

                "mp-btn-primary mp-btn-block",

                selectedRecipes.length === 0 ? "pointer-events-none opacity-50" : "",

              ].join(" ")}

              aria-disabled={selectedRecipes.length === 0}

            >

              {selectedRecipes.length > 0

                ? `查看做菜清单（${selectedRecipes.length} 道）`

                : "先选菜谱再加入清单"}

            </Link>

            <MpButton variant="default" block onClick={() => void load()}>

              换一批推荐

            </MpButton>

          </div>

        </>

      )}

    </MpPage>

  );

}


