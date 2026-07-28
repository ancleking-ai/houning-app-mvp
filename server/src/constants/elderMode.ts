export const ELDER_PILOT_STORE_ID = process.env.POS_PILOT_STORE_ID ?? "STORE-PILOT-001";

export const ELDER_DEFAULT_STORE_PHONE = "021-50887766";

export const ELDER_DEFAULT_STORE_NAME = "厚宁生活超市（试点店）";

/** 常买清单默认排除类目（保健品等） */
export const ELDER_DEFAULT_EXCLUDED_CATEGORIES = ["营养保健"] as const;

export const ELDER_DEFAULT_ANOMALY_AMOUNT_YUAN = 200;

/** 冷启动 · 店长推荐常买（sort 与 elder_frequent_pins 一致） */
export const ELDER_DEFAULT_PIN_PRODUCT_IDS = [
  "P031",
  "P018",
  "P016",
  "P001",
  "P033",
  "P032",
] as const;

export const ELDER_PAYMENT_SAFETY_HINT =
  "只在厚宁官方页面付款，不向私人账户转账";

export const ELDER_HISTORY_LOOKBACK_DAYS = 90;

export const ELDER_FREQUENT_LIMIT = 8;
