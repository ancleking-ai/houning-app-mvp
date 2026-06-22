/** 菜谱封面图元数据（对应 client/public/recipes/{id}.svg） */
export const RECIPE_IMAGE_META: Record<
  string,
  { emoji: string; hue: number; name: string }
> = {
  R001: { emoji: "🥬", hue: 95, name: "白菜炖豆腐" },
  R002: { emoji: "🍅", hue: 8, name: "西红柿炒鸡蛋" },
  R003: { emoji: "🥩", hue: 350, name: "猪肉炖粉条" },
  R004: { emoji: "🐟", hue: 200, name: "清蒸鲈鱼" },
  R005: { emoji: "🥒", hue: 130, name: "丝瓜炒鸡蛋" },
  R006: { emoji: "🥟", hue: 45, name: "韭菜鸡蛋饺子" },
  R007: { emoji: "🍗", hue: 25, name: "宫保鸡丁" },
  R008: { emoji: "🍲", hue: 210, name: "冬瓜排骨汤" },
  R009: { emoji: "🥓", hue: 340, name: "鱼香肉丝" },
  R010: { emoji: "🥓", hue: 355, name: "蒜苗炒腊肉" },
  R011: { emoji: "🥔", hue: 35, name: "土豆炖牛肉" },
  R012: { emoji: "🥬", hue: 145, name: "菠菜鸡蛋汤" },
  R013: { emoji: "🫑", hue: 115, name: "青椒炒肉丝" },
  R014: { emoji: "🍗", hue: 30, name: "香菇蒸鸡腿" },
  R015: { emoji: "🥚", hue: 50, name: "五香茶叶蛋" },
  R016: { emoji: "🥕", hue: 28, name: "炒三丝" },
  R017: { emoji: "🌽", hue: 48, name: "玉米排骨汤" },
  R018: { emoji: "🥬", hue: 100, name: "清炒油菜" },
  R019: { emoji: "🥒", hue: 125, name: "木须肉" },
  R020: { emoji: "🎃", hue: 32, name: "南瓜小米粥" },
  R021: { emoji: "🍱", hue: 18, name: "宫保鸡丁(快手版)" },
  R022: { emoji: "🍱", hue: 340, name: "鱼香肉丝(快手版)" },
  R023: { emoji: "🥗", hue: 135, name: "快手蔬菜大杂烩" },
  R024: { emoji: "🥟", hue: 42, name: "冬季水饺套餐" },
  R025: { emoji: "🍡", hue: 22, name: "香煎丸子时蔬" },
};

export function getRecipeImageUrl(recipeId: string): string {
  return RECIPE_IMAGE_META[recipeId]
    ? `/recipes/${recipeId}.svg`
    : "/recipes/default.svg";
}
