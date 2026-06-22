/** 店长可配置的「本周主推」分类标签（对应 recipes.category_tags 片段） */
export const RECOMMEND_FEATURED_TAG_OPTIONS = [
  "家常菜",
  "炖菜",
  "汤类",
  "清淡",
  "快手菜",
  "预制菜",
  "下饭菜",
  "硬菜",
  "主食",
  "节日菜",
  "早餐",
] as const;

export type RecommendFeaturedTag = (typeof RECOMMEND_FEATURED_TAG_OPTIONS)[number];

export const META_FEATURED_TAGS = "recommend_featured_tags";
export const META_FEATURED_TAGS_UPDATED_AT = "recommend_featured_tags_updated_at";
export const META_FEATURED_TAGS_NOTE = "recommend_featured_tags_note";

export function isValidFeaturedTag(tag: string): tag is RecommendFeaturedTag {
  return (RECOMMEND_FEATURED_TAG_OPTIONS as readonly string[]).includes(tag);
}

export const MAX_FEATURED_TAGS = 3;
