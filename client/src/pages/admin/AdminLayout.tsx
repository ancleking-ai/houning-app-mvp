import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { adminApi } from "../../api/admin";
import AdminAgentFab from "../../components/admin/AdminAgentFab";
import AdminAgentDrawer from "../../components/admin/AdminAgentDrawer";
import AdminAgentPageHint from "../../components/admin/AdminAgentPageHint";
import { AdminAgentPanelProvider } from "../../context/AdminAgentPanelContext";
import { clearAdminToken, getAdminToken } from "../../utils/adminAuth";
import { STORE_NAME } from "../../constants/brand";

const NAV = [
  { to: "/admin", label: "概览", end: true },
  { to: "/admin/agents", label: "AI 团队" },
  { to: "/admin/products", label: "商品" },
  { to: "/admin/recipes", label: "菜谱" },
  { to: "/admin/complaints", label: "客诉", badge: true },
  { to: "/admin/assistant", label: "人工会话", assistantBadge: true },
  { to: "/admin/redeem", label: "核销台" },
  { to: "/admin/pos-desk", label: "虚拟POS" },
  { to: "/admin/price-insights", label: "价格" },
  { to: "/admin/import", label: "批量录入" },
  { to: "/admin/insights", label: "数据" },
  { to: "/admin/recommend-debug", label: "推荐调试" },
  { to: "/admin/members", label: "会员" },
  { to: "/admin/purchases", label: "订单" },
  { to: "/admin/coupons", label: "优惠券" },
  { to: "/admin/cash-rewards", label: "签到现金" },
  { to: "/admin/care-savings", label: "心意罐" },
  { to: "/admin/care-loop", label: "顾家闭环" },
  { to: "/admin/closing-notes", label: "关怀语" },
  { to: "/admin/elder-mode", label: "长辈模式" },
  { to: "/admin/audit", label: "审计" },
  { to: "/admin/plaza", label: "广场" },
];

export default function AdminLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const token = getAdminToken();
  const [pendingComplaints, setPendingComplaints] = useState(0);
  const [pendingAssistantSessions, setPendingAssistantSessions] = useState(0);

  useEffect(() => {
    if (!token) return;
    adminApi
      .getComplaintsPendingCount()
      .then((data) => setPendingComplaints(data.count))
      .catch(() => {
        // ignore badge errors
      });
    adminApi
      .getAssistantInboxCount()
      .then((data) => setPendingAssistantSessions(data.count))
      .catch(() => {
        // ignore badge errors
      });
  }, [token, location.pathname]);

  if (!token) {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  }

  const handleLogout = () => {
    clearAdminToken();
    navigate("/admin/login", { replace: true });
  };

  return (
    <AdminAgentPanelProvider>
      <div className="min-h-screen bg-gray-100">
      <header className="sticky top-0 z-10 border-b border-gray-200 bg-white px-4 py-3">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-gray-900">{STORE_NAME} · 店长台</h1>
            <p className="text-xs text-gray-500">试点店运营（极简 Admin）</p>
          </div>
          <div className="flex items-center gap-2">
            <a href="/" className="text-sm text-emerald-600">
              会员端
            </a>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-600"
            >
              退出
            </button>
          </div>
        </div>
        <nav className="mx-auto mt-3 flex max-w-5xl gap-2 overflow-x-auto">
          {NAV.map((item) => {
            const active = item.end
              ? location.pathname === item.to
              : location.pathname.startsWith(item.to);
            return (
              <button
                key={item.to}
                type="button"
                onClick={() => navigate(item.to)}
                className={[
                  "shrink-0 rounded-full px-4 py-1.5 text-sm",
                  active ? "bg-emerald-600 text-white" : "bg-gray-100 text-gray-600",
                ].join(" ")}
              >
                {item.label}
                {"badge" in item && item.badge && pendingComplaints > 0 && (
                  <span className="ml-1.5 inline-flex min-w-[1.25rem] justify-center rounded-full bg-red-500 px-1.5 text-xs text-white">
                    {pendingComplaints > 99 ? "99+" : pendingComplaints}
                  </span>
                )}
                {"assistantBadge" in item &&
                  item.assistantBadge &&
                  pendingAssistantSessions > 0 && (
                    <span className="ml-1.5 inline-flex min-w-[1.25rem] justify-center rounded-full bg-blue-500 px-1.5 text-xs text-white">
                      {pendingAssistantSessions > 99 ? "99+" : pendingAssistantSessions}
                    </span>
                  )}
              </button>
            );
          })}
        </nav>
      </header>
      <AdminAgentPageHint />
      <main className="mx-auto max-w-5xl px-4 py-4 pb-24">
        <Outlet />
      </main>
      <AdminAgentDrawer />
      <AdminAgentFab />
      </div>
    </AdminAgentPanelProvider>
  );
}
