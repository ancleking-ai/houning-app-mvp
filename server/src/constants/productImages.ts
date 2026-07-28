/** 商品封面图（client/public/products/{id}.svg） */
export const PRODUCT_IMAGE_META: Record<
  string,
  { emoji: string; hue: number; name: string }
> = {
  P001: { emoji: "🥬", hue: 95, name: "大白菜" },
  P002: { emoji: "🥔", hue: 35, name: "土豆" },
  P003: { emoji: "🍅", hue: 8, name: "西红柿" },
  P004: { emoji: "🥒", hue: 125, name: "黄瓜" },
  P005: { emoji: "🫛", hue: 110, name: "豆角" },
  P006: { emoji: "🍆", hue: 280, name: "茄子" },
  P007: { emoji: "🫑", hue: 115, name: "青椒" },
  P008: { emoji: "🥕", hue: 28, name: "胡萝卜" },
  P009: { emoji: "🥬", hue: 145, name: "菠菜" },
  P010: { emoji: "🌿", hue: 100, name: "韭菜" },
  P011: { emoji: "🧅", hue: 45, name: "大葱" },
  P012: { emoji: "🫚", hue: 42, name: "生姜" },
  P013: { emoji: "🧄", hue: 0, name: "大蒜" },
  P014: { emoji: "🍈", hue: 130, name: "冬瓜" },
  P015: { emoji: "🥒", hue: 120, name: "丝瓜" },
  P016: { emoji: "🧈", hue: 48, name: "豆腐" },
  P017: { emoji: "🍜", hue: 38, name: "粉条" },
  P018: { emoji: "🥚", hue: 50, name: "鸡蛋" },
  P019: { emoji: "🥓", hue: 350, name: "五花肉" },
  P020: { emoji: "🥩", hue: 355, name: "猪里脊肉" },
  P021: { emoji: "🥟", hue: 345, name: "猪肉馅" },
  P022: { emoji: "🥩", hue: 5, name: "牛肉" },
  P023: { emoji: "🍗", hue: 30, name: "鸡腿肉" },
  P024: { emoji: "🍗", hue: 25, name: "鸡胸肉" },
  P025: { emoji: "🦴", hue: 20, name: "排骨" },
  P026: { emoji: "🐟", hue: 200, name: "鲈鱼" },
  P027: { emoji: "🐟", hue: 210, name: "带鱼" },
  P028: { emoji: "🦐", hue: 8, name: "虾" },
  P029: { emoji: "🥟", hue: 45, name: "饺子皮" },
  P030: { emoji: "🌾", hue: 42, name: "面粉" },
  P031: { emoji: "🍚", hue: 48, name: "大米" },
  P032: { emoji: "🫒", hue: 55, name: "食用油" },
  P033: { emoji: "🍶", hue: 25, name: "生抽" },
  P034: { emoji: "🍶", hue: 18, name: "老抽" },
  P035: { emoji: "🧂", hue: 0, name: "食盐" },
  P036: { emoji: "🍬", hue: 0, name: "白糖" },
  P037: { emoji: "🍶", hue: 35, name: "醋" },
  P038: { emoji: "🍶", hue: 40, name: "料酒" },
  P039: { emoji: "🍯", hue: 32, name: "蚝油" },
  P040: { emoji: "🫙", hue: 15, name: "豆瓣酱" },
  P041: { emoji: "⭐", hue: 30, name: "八角" },
  P042: { emoji: "🌶️", hue: 8, name: "花椒" },
  P043: { emoji: "🧅", hue: 100, name: "葱花" },
  P044: { emoji: "🌿", hue: 130, name: "香菜" },
  P045: { emoji: "🍄", hue: 30, name: "木耳" },
  P046: { emoji: "🍜", hue: 45, name: "粉丝" },
  P047: { emoji: "🫘", hue: 38, name: "腐竹" },
  P048: { emoji: "🍄", hue: 25, name: "香菇" },
  P049: { emoji: "🌊", hue: 195, name: "海带" },
  P050: { emoji: "🍱", hue: 18, name: "宫保鸡丁料理包" },
  P051: { emoji: "🍱", hue: 340, name: "鱼香肉丝料理包" },
  P052: { emoji: "🥗", hue: 135, name: "清炒时蔬包" },
  P053: { emoji: "🥟", hue: 42, name: "水饺" },
  P054: { emoji: "🍡", hue: 22, name: "丸子" },
  P055: { emoji: "🌭", hue: 12, name: "香肠" },
  P056: { emoji: "🌽", hue: 48, name: "玉米" },
  P057: { emoji: "🍄", hue: 280, name: "蘑菇" },
  P058: { emoji: "🥬", hue: 120, name: "芹菜" },
  P059: { emoji: "🧅", hue: 280, name: "洋葱" },
  P060: { emoji: "🎃", hue: 32, name: "南瓜" },
  P061: { emoji: "🥛", hue: 210, name: "高钙低脂奶" },
  P062: { emoji: "💪", hue: 28, name: "优质蛋白粉" },
  P063: { emoji: "🍼", hue: 200, name: "儿童成长牛奶" },
  P064: { emoji: "🐟", hue: 190, name: "儿童DHA鳕鱼肠" },
};

export function getProductImageUrl(productId: string): string {
  return PRODUCT_IMAGE_META[productId]
    ? `/products/${productId}.svg`
    : "/products/default.svg";
}

export function getProductImageMeta(productId: string, productName: string) {
  return (
    PRODUCT_IMAGE_META[productId] ?? {
      emoji: "🛒",
      hue: 145,
      name: productName,
    }
  );
}
