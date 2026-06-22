const ZONE_VISUALS: Record<string, { emoji: string; from: string; to: string }> = {
  蔬菜区: { emoji: "🥬", from: "#e8f5e9", to: "#c8e6c9" },
  肉类区: { emoji: "🥩", from: "#ffebee", to: "#ffcdd2" },
  水产区: { emoji: "🐟", from: "#e3f2fd", to: "#bbdefb" },
  蛋类区: { emoji: "🥚", from: "#fff8e1", to: "#ffecb3" },
  冷柜区: { emoji: "🧊", from: "#e0f7fa", to: "#b2ebf2" },
  豆制品: { emoji: "🫘", from: "#f3e5f5", to: "#e1bee7" },
  干货区: { emoji: "🌾", from: "#fff3e0", to: "#ffe0b2" },
  调味品区: { emoji: "🧂", from: "#fce4ec", to: "#f8bbd0" },
  香料区: { emoji: "🌿", from: "#f1f8e9", to: "#dcedc8" },
  粮油区: { emoji: "🍚", from: "#fffde7", to: "#fff9c4" },
  面食区: { emoji: "🍜", from: "#fff3e0", to: "#ffe0b2" },
  预制菜区: { emoji: "🍱", from: "#e8eaf6", to: "#c5cae9" },
  冷冻区: { emoji: "❄️", from: "#e1f5fe", to: "#b3e5fc" },
};

const DEFAULT_VISUAL = { emoji: "🛒", from: "#f5f5f5", to: "#eeeeee" };

export function getProductVisual(shelfZone: string, category: string | null) {
  if (ZONE_VISUALS[shelfZone]) {
    return ZONE_VISUALS[shelfZone];
  }
  if (category?.includes("菜")) {
    return ZONE_VISUALS["蔬菜区"];
  }
  return DEFAULT_VISUAL;
}

export const HOME_ZONE_SHORTCUTS = [
  { zone: "蔬菜区", label: "鲜蔬" },
  { zone: "肉类区", label: "肉禽" },
  { zone: "水产区", label: "水产" },
  { zone: "蛋类区", label: "蛋品" },
  { zone: "冷柜区", label: "冷鲜" },
  { zone: "预制菜区", label: "快手" },
  { zone: "粮油区", label: "粮油" },
  { zone: "冷冻区", label: "冷冻" },
] as const;

export function scrollToShelfZone(zone: string): void {
  const element = document.getElementById(`shelf-${encodeURIComponent(zone)}`);
  element?.scrollIntoView({ behavior: "smooth", block: "start" });
}
