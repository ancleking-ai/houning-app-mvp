import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { trackPageView } from "../utils/analytics";

const PAGE_LABELS: Record<string, string> = {
  "/": "首页",
  "/categories": "商品分类",
  "/cart": "配送篮",
  "/checkout": "确认订单",
  "/store-plan": "到店清单",
  "/cash-checkin": "签到领现金",
  "/recipes": "选菜谱",
  "/recommendations": "购后推荐",
  "/shopping-list": "做菜清单",
  "/quick-dishes": "快手菜",
  "/settings": "我的",
};

export function usePageViewTracking(layoutMode?: string): void {
  const location = useLocation();

  useEffect(() => {
    const path = location.pathname;
    const label = PAGE_LABELS[path] ?? path;
    trackPageView(path, {
      label,
      search: location.search || undefined,
      layout_mode: layoutMode,
    });
  }, [location.pathname, location.search, layoutMode]);
}
