export type StorageZone = "pantry" | "fridge" | "freezer";

export interface FoodStorageProfile {
  storage_zone: StorageZone;
  storage_label: string;
  shelf_life_days: number;
  consume_days_base: number;
  snack: boolean;
  dairy: boolean;
  tip: string;
}

const SHELF_ZONE_PROFILES: Record<string, FoodStorageProfile> = {
  蔬菜区: {
    storage_zone: "fridge",
    storage_label: "冰箱冷藏",
    shelf_life_days: 5,
    consume_days_base: 3,
    snack: false,
    dairy: false,
    tip: "建议 0–4℃ 冷藏，叶菜类用保鲜袋封好，避免挤压",
  },
  肉类区: {
    storage_zone: "fridge",
    storage_label: "冰箱冷藏",
    shelf_life_days: 3,
    consume_days_base: 2,
    snack: false,
    dairy: false,
    tip: "生肉建议分装冷藏，2–3 天内烹饪；长期存放可冷冻",
  },
  水产区: {
    storage_zone: "fridge",
    storage_label: "冰箱冷藏",
    shelf_life_days: 2,
    consume_days_base: 1,
    snack: false,
    dairy: false,
    tip: "水产易变质，建议当日或次日食用，或清洗后冷冻",
  },
  蛋类区: {
    storage_zone: "fridge",
    storage_label: "冰箱冷藏",
    shelf_life_days: 14,
    consume_days_base: 7,
    snack: false,
    dairy: false,
    tip: "大头朝上冷藏，避免与气味重的食物同放",
  },
  冷柜区: {
    storage_zone: "fridge",
    storage_label: "冰箱冷藏",
    shelf_life_days: 7,
    consume_days_base: 4,
    snack: false,
    dairy: true,
    tip: "冷柜商品（如豆腐、酸奶类）开封后尽快食用",
  },
  豆制品: {
    storage_zone: "fridge",
    storage_label: "冰箱冷藏",
    shelf_life_days: 5,
    consume_days_base: 3,
    snack: false,
    dairy: false,
    tip: "浸水冷藏可延长 1–2 天，开袋后 24 小时内用完",
  },
  冷冻区: {
    storage_zone: "freezer",
    storage_label: "冷冻保存",
    shelf_life_days: 90,
    consume_days_base: 14,
    snack: false,
    dairy: false,
    tip: "保持 -18℃ 以下冷冻；解冻后勿反复冻融",
  },
  预制菜区: {
    storage_zone: "fridge",
    storage_label: "冰箱冷藏",
    shelf_life_days: 5,
    consume_days_base: 3,
    snack: false,
    dairy: false,
    tip: "按包装说明冷藏，开封后当天食用更佳",
  },
  干货区: {
    storage_zone: "pantry",
    storage_label: "常温阴凉",
    shelf_life_days: 180,
    consume_days_base: 30,
    snack: true,
    dairy: false,
    tip: "密封防潮避光，开袋后尽快用完",
  },
  粮油区: {
    storage_zone: "pantry",
    storage_label: "常温阴凉",
    shelf_life_days: 365,
    consume_days_base: 60,
    snack: false,
    dairy: false,
    tip: "米面油避光干燥存放，开封后注意防虫防潮",
  },
  调味品区: {
    storage_zone: "pantry",
    storage_label: "常温阴凉",
    shelf_life_days: 365,
    consume_days_base: 90,
    snack: false,
    dairy: false,
    tip: "开封后盖紧，酱油醋类阴凉处保存",
  },
  香料区: {
    storage_zone: "pantry",
    storage_label: "常温阴凉",
    shelf_life_days: 365,
    consume_days_base: 60,
    snack: false,
    dairy: false,
    tip: "香料需密封防潮，避免阳光直射",
  },
  面食区: {
    storage_zone: "pantry",
    storage_label: "常温阴凉",
    shelf_life_days: 30,
    consume_days_base: 7,
    snack: false,
    dairy: false,
    tip: "面食/面皮建议干燥保存，开封后尽快使用",
  },
};

const PRODUCT_OVERRIDES: Record<string, Partial<FoodStorageProfile>> = {
  P016: {
    dairy: true,
    shelf_life_days: 3,
    consume_days_base: 2,
    tip: "豆腐冷藏 48 小时内食用最佳，不可冷冻后再解冻",
  },
  P053: {
    storage_zone: "freezer",
    storage_label: "冷冻保存",
    shelf_life_days: 120,
    consume_days_base: 10,
    tip: "水饺冷冻保存，按包装说明，勿反复解冻",
  },
  P054: {
    snack: true,
    shelf_life_days: 60,
    consume_days_base: 10,
    tip: "冷冻丸子按包装说明存放，解冻后当天用完",
  },
  P055: {
    snack: true,
    shelf_life_days: 90,
    consume_days_base: 14,
    tip: "烤肠/香肠冷冻可存较久，开封后冷藏 3 天内食用",
  },
  P045: { snack: true, consume_days_base: 21 },
  P046: { snack: true, consume_days_base: 14 },
  P047: { snack: true, consume_days_base: 14 },
};

const NAME_PATTERN_OVERRIDES: { pattern: RegExp; patch: Partial<FoodStorageProfile> }[] = [
  {
    pattern: /酸奶|鲜奶|乳酪|牛奶/i,
    patch: {
      storage_zone: "fridge",
      storage_label: "冰箱冷藏",
      dairy: true,
      shelf_life_days: 7,
      consume_days_base: 3,
      tip: "乳制品需 2–6℃ 冷藏，开封后 24–48 小时内饮/食用",
    },
  },
  {
    pattern: /零食|饼干|薯片|坚果/i,
    patch: {
      snack: true,
      storage_zone: "pantry",
      storage_label: "常温阴凉",
      shelf_life_days: 120,
      consume_days_base: 21,
      tip: "零食密封保存，开袋后防潮防软",
    },
  },
];

const DEFAULT_PROFILE: FoodStorageProfile = {
  storage_zone: "pantry",
  storage_label: "常温阴凉",
  shelf_life_days: 30,
  consume_days_base: 7,
  snack: false,
  dairy: false,
  tip: "按包装说明存放，开封后尽快食用",
};

export function getFoodStorageProfile(input: {
  product_id: string;
  product_name: string;
  shelf_zone: string;
  category: string | null;
  is_on_sale: number;
}): FoodStorageProfile & { is_near_expiry_deal: boolean; effective_shelf_life_days: number } {
  const base =
    SHELF_ZONE_PROFILES[input.shelf_zone] ??
    SHELF_ZONE_PROFILES[input.shelf_zone.split("/")[0] ?? ""] ??
    DEFAULT_PROFILE;

  let profile: FoodStorageProfile = { ...base, ...PRODUCT_OVERRIDES[input.product_id] };

  const categoryText = `${input.category ?? ""} ${input.product_name}`;
  for (const rule of NAME_PATTERN_OVERRIDES) {
    if (rule.pattern.test(categoryText)) {
      profile = { ...profile, ...rule.patch };
      break;
    }
  }

  const is_near_expiry_deal = input.is_on_sale === 1;
  const effective_shelf_life_days = is_near_expiry_deal
    ? Math.max(1, Math.round(profile.shelf_life_days * (profile.dairy ? 0.35 : profile.snack ? 0.5 : 0.45)))
    : profile.shelf_life_days;

  return {
    ...profile,
    is_near_expiry_deal,
    effective_shelf_life_days,
  };
}

export function estimateConsumeDays(consumeDaysBase: number, familySize: number): number {
  const size = Math.min(Math.max(familySize, 1), 8);
  return Math.max(1, Math.round((consumeDaysBase * 2) / size));
}

export function storageZoneLabel(zone: StorageZone): string {
  if (zone === "fridge") return "冷藏";
  if (zone === "freezer") return "冷冻";
  return "常温";
}
