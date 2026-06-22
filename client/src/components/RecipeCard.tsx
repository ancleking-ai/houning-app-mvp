import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { RecipeSummary } from "../types/api";
import HealthTagBadges from "./HealthTagBadges";
import RecipeCoverageBadge from "./RecipeCoverageBadge";
import RecipeRecommendLabels from "./RecipeRecommendLabels";
import RecipeRecommendReason from "./RecipeRecommendReason";
import RecipeImage from "./RecipeImage";
import { formatCategoryTags } from "../utils/storage";

interface RecipeCardProps {
  recipe: RecipeSummary;
  footer?: ReactNode;
  healthPreferences?: string[];
  source?: "browse" | "post_purchase" | "quick_dishes";
  variant?: "list" | "grid";
  saleUpdatedAtLabel?: string;
}

export default function RecipeCard({
  recipe,
  footer,
  healthPreferences = [],
  source = "browse",
  variant = "grid",
  saleUpdatedAtLabel,
}: RecipeCardProps) {
  if (variant === "list") {
    return (
      <div>
        <Link
          to={`/recipes/${recipe.recipe_id}`}
          state={
            source === "post_purchase" && recipe.match_count != null
              ? {
                  source,
                  matchCount: recipe.match_count,
                  recommend_labels: recipe.recommend_labels,
                }
              : recipe.recommend_labels?.length
                ? { source, recommend_labels: recipe.recommend_labels }
                : { source }
          }
          className="mp-cell flex w-full text-left active:bg-gray-50"
        >
          <div className="mr-3 h-[72px] w-[72px] shrink-0 overflow-hidden rounded-lg bg-gray-100">
            <RecipeImage recipe={recipe} className="h-full w-full" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-wx font-medium text-wx-text">{recipe.recipe_name}</h3>
            <p className="mt-0.5 truncate text-wx-sm text-wx-secondary">
              {formatCategoryTags(recipe.category_tags)}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-wx-xs text-wx-secondary">
              {recipe.cooking_time_minutes != null && (
                <span>{recipe.cooking_time_minutes} 分钟</span>
              )}
              {recipe.difficulty && <span>{recipe.difficulty}</span>}
              {recipe.sale_ingredient_count != null && recipe.sale_ingredient_count > 0 && (
                <span className="mp-tag">
                  含特价食材
                  {saleUpdatedAtLabel ? ` · ${saleUpdatedAtLabel}` : ""}
                </span>
              )}
            </div>
            <div className="mt-1.5">
              <HealthTagBadges
                healthTagsRaw={recipe.health_tags}
                userPreferences={healthPreferences}
              />
            </div>
            <RecipeRecommendLabels labels={recipe.recommend_labels} className="mt-1.5" />
            {source === "post_purchase" && (
              <RecipeCoverageBadge
                coverageRatio={recipe.coverage_ratio}
                mainMatchCount={recipe.main_match_count}
                mainTotal={recipe.main_total}
                missingCount={recipe.missing_count}
                missingOnSale={recipe.missing_on_sale}
                className="mt-1.5"
              />
            )}
            <RecipeRecommendReason reason={recipe.recommend_reason} />
          </div>
          <span className="mp-cell-arrow"></span>
        </Link>
        {footer && (
          <div className="border-t border-wx-border bg-white px-4 py-2 text-wx-sm">{footer}</div>
        )}
      </div>
    );
  }

  return (
    <article className="pdd-recipe-card">
        <Link
          to={`/recipes/${recipe.recipe_id}`}
          state={
            source === "post_purchase" && recipe.match_count != null
              ? {
                  source,
                  matchCount: recipe.match_count,
                  recommend_labels: recipe.recommend_labels,
                }
              : recipe.recommend_labels?.length
                ? { source, recommend_labels: recipe.recommend_labels }
                : { source }
          }
          className="block"
        >
        <div className="pdd-recipe-thumb">
          <RecipeImage recipe={recipe} className="h-full w-full" />
          {recipe.sale_ingredient_count != null && recipe.sale_ingredient_count > 0 && (
            <span className="absolute left-0 top-0 max-w-[88px] rounded-br-lg bg-pdd-red px-1.5 py-0.5 text-[10px] font-bold leading-tight text-white">
              含特价食材
              {saleUpdatedAtLabel && (
                <span className="mt-0.5 block text-[8px] font-normal opacity-90">
                  {saleUpdatedAtLabel}
                </span>
              )}
            </span>
          )}
        </div>
        <div className="pdd-recipe-body">
          <h3 className="pdd-recipe-name">{recipe.recipe_name}</h3>
          <p className="pdd-recipe-meta">
            {formatCategoryTags(recipe.category_tags)}
            {recipe.cooking_time_minutes != null && ` · ${recipe.cooking_time_minutes}分钟`}
          </p>
          <div className="mt-1.5">
            <HealthTagBadges
              healthTagsRaw={recipe.health_tags}
              userPreferences={healthPreferences}
            />
          </div>
          <RecipeRecommendLabels labels={recipe.recommend_labels} className="mt-1.5" />
          {source === "post_purchase" && (
            <RecipeCoverageBadge
              coverageRatio={recipe.coverage_ratio}
              mainMatchCount={recipe.main_match_count}
              mainTotal={recipe.main_total}
              missingCount={recipe.missing_count}
              missingOnSale={recipe.missing_on_sale}
              className="mt-1.5"
            />
          )}
          <RecipeRecommendReason reason={recipe.recommend_reason} />
          {footer && <div className="mt-1 text-[11px] text-wx-secondary">{footer}</div>}
        </div>
      </Link>
    </article>
  );
}
