/** 过敏食物（含「无」选项，与其他互斥） */
export const FOOD_ALLERGY_OPTIONS = [
  "无已知过敏",
  "花生",
  "坚果",
  "海鲜",
  "牛奶",
  "鸡蛋",
  "大豆",
  "麸质",
  "芝麻",
] as const;

export type FoodAllergy = (typeof FOOD_ALLERGY_OPTIONS)[number];

export const FOOD_ALLERGY_NONE = "无已知过敏" as const;

/** 慢性病（含「无」，与其他互斥） */
export const CHRONIC_CONDITION_OPTIONS = [
  "无",
  "高血压",
  "糖尿病",
  "高血脂",
  "痛风",
  "肾病",
  "胃病",
  "甲状腺",
] as const;

export type ChronicCondition = (typeof CHRONIC_CONDITION_OPTIONS)[number];

export const CHRONIC_CONDITION_NONE = "无" as const;

/** 忌口 / 饮食禁忌 */
export const DIETARY_RESTRICTION_OPTIONS = [
  "忌辛辣",
  "忌生冷",
  "忌油炸",
  "忌内脏",
  "忌海鲜",
  "忌牛羊肉",
  "忌猪肉",
  "素食",
  "清真",
] as const;

export type DietaryRestriction = (typeof DIETARY_RESTRICTION_OPTIONS)[number];

/** 饮食目标（营养团队建议） */
export const DIETARY_GOAL_OPTIONS = [
  "控体重",
  "易消化",
  "少油烟",
  "增营养",
  "控血糖",
] as const;

export type DietaryGoal = (typeof DIETARY_GOAL_OPTIONS)[number];

/** 营养侧重（针对儿童、老人等） */
export const NUTRITION_FOCUS_OPTIONS = [
  "补钙",
  "补铁",
  "高蛋白",
  "高纤维",
  "低嘌呤",
] as const;

export type NutritionFocus = (typeof NUTRITION_FOCUS_OPTIONS)[number];

export function isValidFoodAllergy(value: string): value is FoodAllergy {
  return (FOOD_ALLERGY_OPTIONS as readonly string[]).includes(value);
}

export function isValidChronicCondition(value: string): value is ChronicCondition {
  return (CHRONIC_CONDITION_OPTIONS as readonly string[]).includes(value);
}

export function isValidDietaryRestriction(value: string): value is DietaryRestriction {
  return (DIETARY_RESTRICTION_OPTIONS as readonly string[]).includes(value);
}

export function isValidDietaryGoal(value: string): value is DietaryGoal {
  return (DIETARY_GOAL_OPTIONS as readonly string[]).includes(value);
}

export function isValidNutritionFocus(value: string): value is NutritionFocus {
  return (NUTRITION_FOCUS_OPTIONS as readonly string[]).includes(value);
}

/** 慢性病 → 推荐侧健康标签 */
export const CONDITION_HEALTH_TAG_MAP: Record<string, string[]> = {
  高血压: ["低盐"],
  糖尿病: ["低糖"],
  高血脂: ["控脂"],
  痛风: ["控脂", "清淡"],
  肾病: ["低盐", "控脂"],
  胃病: ["清淡"],
  甲状腺: ["控脂"],
};

/** 饮食目标 → 健康标签 */
export const GOAL_HEALTH_TAG_MAP: Record<string, string[]> = {
  控体重: ["控脂", "清淡"],
  易消化: ["清淡"],
  少油烟: ["清淡"],
  控血糖: ["低糖"],
};

/** 过敏关键词 → 匹配商品/菜名 */
export const ALLERGY_NAME_PATTERNS: Record<string, RegExp> = {
  花生: /花生/,
  坚果: /核桃|杏仁|腰果|坚果|松子|夏威夷果/,
  海鲜: /虾|蟹|鱼|贝|鱿|蛤|鲍|海带|紫菜|带鱼|鲈鱼|三文鱼|海鲜|干贝|元贝/,
  牛奶: /牛奶|鲜奶|奶粉|黄油|芝士|奶酪|乳|酸奶|淡奶油/,
  鸡蛋: /鸡蛋|蛋花|蛋液|咸蛋|皮蛋/,
  大豆: /豆腐|豆浆|黄豆|豆皮|豆干|腐竹|毛豆|扁豆/,
  麸质: /面粉|面条|挂面|馒头|面包|饺子|馄饨|意面|小麦/,
  芝麻: /芝麻|麻油/,
};

/** 忌口 → 匹配商品/菜名/分类 */
export const RESTRICTION_NAME_PATTERNS: Record<string, RegExp> = {
  忌辛辣: /辣|椒|川|湘/,
  忌生冷: /沙拉|刺身|冰|凉面|生/,
  忌油炸: /炸|酥|油条|薯片/,
  忌内脏: /肝|腰|心|肚|肥肠|鸭血|猪杂/,
  忌海鲜: ALLERGY_NAME_PATTERNS.海鲜,
  忌牛羊肉: /牛|羊|牛腩|牛排|羊肉|牛肉/,
  忌猪肉: /猪|排骨|五花|里脊|火腿|培根|香肠/,
  素食: /猪|牛|羊|鸡|鸭|鱼|虾|蟹|肉|排骨|培根|火腿/,
  清真: /猪|排骨|五花|培根|火腿|香肠/,
};

export const NUTRITION_FOCUS_PATTERNS: Record<string, RegExp> = {
  低嘌呤: /内脏|肝|腰|海鲜|虾|蟹|贝|豆|菇|菠菜|啤酒/,
};
