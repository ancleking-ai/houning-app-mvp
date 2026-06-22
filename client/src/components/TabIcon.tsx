export type TabIconName =
  | "home"
  | "shop"
  | "cart"
  | "recipe"
  | "plaza"
  | "settings"
  | "category";

interface TabIconProps {
  name: TabIconName;
  active?: boolean;
  className?: string;
  accentColor?: string;
}

export default function TabIcon({
  name,
  active = false,
  className = "",
  accentColor,
}: TabIconProps) {
  const color = active ? (accentColor ?? "#e02e24") : "#888888";

  const icons: Record<TabIconName, JSX.Element> = {
    home: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5Z"
          stroke={color}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    ),
    shop: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M4 7h16l-1.2 11H5.2L4 7Z"
          stroke={color}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M9 7V5a3 3 0 0 1 6 0v2"
          stroke={color}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    ),
    cart: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M6 6h15l-1.5 9H7.5L6 6Z"
          stroke={color}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <circle cx="9" cy="19" r="1.5" fill={color} />
        <circle cx="17" cy="19" r="1.5" fill={color} />
        <path d="M3 3h2l1 2" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    ),
    recipe: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M6 4h12v16H6V4Z"
          stroke={color}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path d="M9 8h6M9 12h6M9 16h4" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    ),
    plaza: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
        <rect x="4" y="4" width="16" height="16" rx="3" stroke={color} strokeWidth="1.8" />
        <circle cx="9" cy="10" r="1.5" fill={color} />
        <path d="M4 16l4-4 3 3 5-6 4 5" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    settings: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
        <circle cx="12" cy="12" r="3" stroke={color} strokeWidth="1.8" />
        <path
          d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"
          stroke={color}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    ),
    category: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
        <rect x="4" y="4" width="7" height="7" rx="1.5" stroke={color} strokeWidth="1.8" />
        <rect x="13" y="4" width="7" height="7" rx="1.5" stroke={color} strokeWidth="1.8" />
        <rect x="4" y="13" width="7" height="7" rx="1.5" stroke={color} strokeWidth="1.8" />
        <rect x="13" y="13" width="7" height="7" rx="1.5" stroke={color} strokeWidth="1.8" />
      </svg>
    ),
  };

  return <span className={className}>{icons[name]}</span>;
}
