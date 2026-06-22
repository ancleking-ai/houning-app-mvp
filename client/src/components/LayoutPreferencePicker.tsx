import type { LayoutPreference } from "../types/api";
import { useUser } from "../context/UserContext";
import type { TabIconName } from "./TabIcon";

export interface LayoutNavItem {
  to: string;
  label: string;
  icon: TabIconName;
}

const FAMILY_NAV: LayoutNavItem[] = [
  { to: "/", label: "首页", icon: "home" },
  { to: "/categories", label: "分类", icon: "category" },
  { to: "/cart", label: "购物车", icon: "cart" },
  { to: "/settings", label: "我的", icon: "settings" },
];

const ELDER_NAV: LayoutNavItem[] = [
  { to: "/", label: "首页", icon: "home" },
  { to: "/shopping-list", label: "清单", icon: "cart" },
  { to: "/settings", label: "我的", icon: "settings" },
];

export function useLayoutNavItems(): LayoutNavItem[] {
  const { isElderMode } = useUser();
  return isElderMode ? ELDER_NAV : FAMILY_NAV;
}

const OPTIONS: { value: LayoutPreference; label: string; desc: string }[] = [
  { value: "family", label: "家庭版", desc: "标准字号与完整导航" },
  { value: "elder", label: "老年版", desc: "更大字号、更高对比度、简化导航" },
];

interface LayoutPreferencePickerProps {
  value: LayoutPreference;
  onChange: (value: LayoutPreference) => void;
  disabled?: boolean;
}

export default function LayoutPreferencePicker({
  value,
  onChange,
  disabled = false,
}: LayoutPreferencePickerProps) {
  return (
    <div className="px-4 pb-4">
      {OPTIONS.map((option) => {
        const active = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={[
              "mb-2 w-full rounded-xl border px-4 py-3 text-left",
              active ? "border-pdd-red bg-pdd-pink" : "border-wx-border bg-white",
            ].join(" ")}
          >
            <div className="text-wx font-medium text-wx-text">{option.label}</div>
            <div className="mt-1 text-wx-xs text-wx-secondary">{option.desc}</div>
          </button>
        );
      })}
    </div>
  );
}
