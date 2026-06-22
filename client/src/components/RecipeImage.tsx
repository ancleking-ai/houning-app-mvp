import type { RecipeSummary } from "../types/api";
import { getRecipeCardColor } from "../utils/storage";

interface RecipeImageProps {
  recipe: Pick<RecipeSummary, "recipe_id" | "recipe_name" | "image_url">;
  className?: string;
}

export default function RecipeImage({ recipe, className = "" }: RecipeImageProps) {
  const src =
    recipe.image_url && recipe.image_url.length > 0
      ? recipe.image_url
      : `/recipes/${recipe.recipe_id}.svg`;

  return (
    <img
      src={src}
      alt={recipe.recipe_name}
      className={["h-full w-full object-cover", className].join(" ")}
      loading="lazy"
      style={{ backgroundColor: getRecipeCardColor(recipe.recipe_id) }}
    />
  );
}
