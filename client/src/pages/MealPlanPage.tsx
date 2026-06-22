import { useCallback, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, ApiError } from "../api/client";
import { LoadingState } from "../components/AsyncState";
import MpNavBar, { MpButton, MpCell, MpCellGroup, MpFooterBar, MpPage, MpPanel } from "../components/mp";
import FamilyProfileNudgeBanner from "../components/FamilyProfileNudgeBanner";
import RecipeImage from "../components/RecipeImage";
import RecipeRecommendLabels from "../components/RecipeRecommendLabels";
import RecommendationContextBanner from "../components/RecommendationContextBanner";
import { useSelectedRecipes } from "../hooks/useSelectedRecipes";
import { useUser } from "../context/UserContext";
import type { MealPlanMode, MealPlanResult } from "../types/api";
import { trackEvent } from "../utils/analytics";

const MODES: {
  mode: MealPlanMode;
  title: string;
  desc: string;
  emoji: string;
}[] = [
  {
    mode: "quick",
    title: "省时模式",
    desc: "快手菜、30 分钟内搞定，适合工作日",
    emoji: "⚡",
  },
  {
    mode: "healthy",
    title: "健康养生",
    desc: "按你的健康偏好搭配清淡低盐菜谱",
    emoji: "🥗",
  },
  {
    mode: "family",
    title: "孩子爱吃",
    desc: "家常菜为主，难度适中、口味亲和",
    emoji: "👨‍👩‍👧",
  },
];

export default function MealPlanPage() {
  const navigate = useNavigate();
  const { user, healthPreferences } = useUser();
  const { replaceRecipes } = useSelectedRecipes();
  const [selectedMode, setSelectedMode] = useState<MealPlanMode>("quick");
  const [plan, setPlan] = useState<MealPlanResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [applied, setApplied] = useState(false);

  const generate = useCallback(async () => {
    setLoading(true);
    setError(null);
    setApplied(false);
    try {
      const result = await api.generateMealPlan({
        mode: selectedMode,
        days: 7,
        user_id: user?.user_id,
        health_preferences: healthPreferences,
        exclude_recipe_ids: plan?.recipe_ids,
      });
      setPlan(result);
      trackEvent("meal_plan_generated", {
        mode: result.mode,
        day_count: result.days.length,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "生成失败");
    } finally {
      setLoading(false);
    }
  }, [selectedMode, healthPreferences, plan?.recipe_ids]);

  const handleApply = () => {
    if (!plan) return;
    replaceRecipes(plan.recipe_ids);
    trackEvent("meal_plan_applied_to_list", {
      mode: plan.mode,
      recipe_count: plan.recipe_ids.length,
    });
    setApplied(true);
  };

  return (
    <MpPage footerBar={plan ? "double" : true}>
      <MpNavBar
        title="一周饮食计划"
        subtitle="选模式，生成 7 天菜谱，一键加入清单"
        showBack
        onBack={() => navigate(-1)}
      />

      <MpPanel className="px-4 py-3">
        <p className="text-wx-sm text-wx-secondary">
          为 {user?.family_size ?? 2} 人家庭规划一周晚餐，生成后可合并进做菜清单并按货架采购。
        </p>
      </MpPanel>

      <MpPanel title="选择模式">
        <MpCellGroup>
          {MODES.map((item) => (
            <MpCell
              key={item.mode}
              onClick={() => {
                setSelectedMode(item.mode);
                setPlan(null);
                setApplied(false);
              }}
            >
              <div className="flex w-full items-center gap-3">
                <span className="text-2xl">{item.emoji}</span>
                <div className="min-w-0 flex-1 text-left">
                  <p className="font-medium text-wx-text">{item.title}</p>
                  <p className="mt-0.5 text-wx-xs text-wx-secondary">{item.desc}</p>
                </div>
                <span
                  className={[
                    "h-5 w-5 shrink-0 rounded-full border-2",
                    selectedMode === item.mode
                      ? "border-pdd-red bg-pdd-red"
                      : "border-gray-300",
                  ].join(" ")}
                />
              </div>
            </MpCell>
          ))}
        </MpCellGroup>
      </MpPanel>

      {selectedMode === "healthy" && healthPreferences.length === 0 && (
        <div className="mp-panel mx-3 mb-3 px-4 py-3">
          <p className="text-wx-sm text-wx-secondary">
            尚未设置健康偏好，将优先推荐清淡菜谱。
            <Link to="/settings" className="ml-1 text-pdd-red">
              去设置
            </Link>
          </p>
        </div>
      )}

      {error && (
        <div className="mx-3 mb-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading && <LoadingState text="正在规划本周菜谱..." />}

      {plan?.recommendation_context && (
        <RecommendationContextBanner context={plan.recommendation_context} className="mx-3 mb-2" />
      )}

      {plan && !loading && (
        <>
          <FamilyProfileNudgeBanner variant="home" />
          <MpPanel title={`${plan.mode_label} · ${plan.days.length} 天`}>
          <MpCellGroup>
            {plan.days.map((day) => (
              <Link
                key={day.day_index}
                to={`/recipes/${day.recipe.recipe_id}?source=meal_plan`}
                className="mp-cell block active:bg-gray-50"
              >
                <div className="flex w-full items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-pdd-pink text-sm font-semibold text-pdd-red">
                    {day.weekday_label.slice(1)}
                  </div>
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-gray-100">
                    <RecipeImage recipe={day.recipe} className="h-full w-full" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-wx-xs text-wx-secondary">{day.weekday_label}</p>
                    <p className="truncate font-medium text-wx-text">{day.recipe.recipe_name}</p>
                    <p className="mt-0.5 text-wx-xs text-wx-secondary">
                      {day.recipe.cooking_time_minutes != null
                        ? `${day.recipe.cooking_time_minutes} 分钟`
                        : "—"}
                      {day.recipe.difficulty ? ` · ${day.recipe.difficulty}` : ""}
                    </p>
                    <RecipeRecommendLabels
                      labels={day.recipe.recommend_labels}
                      className="mt-1"
                    />
                  </div>
                  <span className="text-wx-secondary"></span>
                </div>
              </Link>
            ))}
          </MpCellGroup>
          </MpPanel>
        </>
      )}

      <MpFooterBar>
        {!plan ? (
          <MpButton block disabled={loading} onClick={() => void generate()}>
            {loading ? "生成中" : "生成一周计划"}
          </MpButton>
        ) : (
          <>
            <MpButton block onClick={handleApply}>
              {applied ? "已加入做菜清单，可去生成购物清单" : "加入做菜清单"}
            </MpButton>
            <div className="grid grid-cols-2 gap-2">
              <MpButton variant="default" block disabled={loading} onClick={() => void generate()}>
                换一批
              </MpButton>
              <MpButton variant="default" block onClick={() => navigate("/shopping-list")}>
                查看清单
              </MpButton>
            </div>
            {applied && (
              <p className="text-center text-wx-xs text-pdd-red">
                已写入 {plan.recipe_ids.length} 道菜，可去清单生成采购单
              </p>
            )}
          </>
        )}
      </MpFooterBar>
    </MpPage>
  );
}
