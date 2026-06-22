import { Link } from "react-router-dom";

const SHORTCUTS = [
  { to: "/settings/family-members", label: "家庭", emoji: "👨‍👩‍👧" },
  { to: "/plaza/coupons", label: "券包", emoji: "🎫" },
  { to: "/plaza/my", label: "晒菜", emoji: "📸" },
  { to: "/plaza/favorites", label: "收藏", emoji: "❤️" },
  { to: "/plaza/badges", label: "徽章", emoji: "🏅" },
  { to: "/recipes", label: "菜谱", emoji: "📖" },
  { to: "/meal-plan", label: "一周", emoji: "📅" },
  { to: "/settings/food-reminders", label: "储鲜", emoji: "🧊" },
  { to: "/shopping-list", label: "清单", emoji: "📝" },
  { to: "/plaza", label: "广场", emoji: "👨‍🍳" },
] as const;

export default function SettingsShortcutGrid() {
  return (
    <nav className="pdd-shortcut-grid" aria-label="常用功能">
      {SHORTCUTS.map((item) => (
        <Link key={item.label} to={item.to} className="pdd-shortcut-item">
          <span className="pdd-shortcut-icon" aria-hidden>
            {item.emoji}
          </span>
          <span className="pdd-shortcut-label">{item.label}</span>
        </Link>
      ))}
    </nav>
  );
}
