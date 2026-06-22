import { NavLink } from "react-router-dom";
import TabIcon, { type TabIconName } from "./TabIcon";
import { useNotifications } from "../context/NotificationContext";
import { useSelectedProducts } from "../hooks/useSelectedProducts";
import { useLayoutNavItems } from "./LayoutPreferencePicker";

export default function BottomNav() {
  const navItems = useLayoutNavItems();
  const { unreadCount } = useNotifications();
  const { selectedProducts } = useSelectedProducts();
  const cartCount = selectedProducts.length;

  return (
    <nav className="mp-tabbar" style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}>
      <div className="mp-tabbar-inner">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/"}
            className={({ isActive }) =>
              [
                "mp-tab-item relative",
                isActive ? "mp-tab-item-active pdd-tab-active" : "mp-tab-item-inactive",
              ].join(" ")
            }
          >
            {({ isActive }) => (
              <>
                <span className="relative">
                  <TabIcon
                    name={item.icon}
                    active={isActive}
                    accentColor="#e02e24"
                  />
                  {item.to === "/cart" && cartCount > 0 && (
                    <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-pdd-red px-1 text-[9px] font-medium text-white">
                      {cartCount > 99 ? "99+" : cartCount}
                    </span>
                  )}
                  {item.to === "/settings" && unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-wx-red px-1 text-[9px] font-medium text-white">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </span>
                <span className="max-w-full truncate text-[10px] leading-none">
                  {item.label}
                </span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

export type { TabIconName };
