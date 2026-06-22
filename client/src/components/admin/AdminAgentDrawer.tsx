import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { adminApi } from "../../api/admin";
import { useAdminAgentPanel } from "../../context/AdminAgentPanelContext";
import AdminAgentChat from "./AdminAgentChat";

export default function AdminAgentDrawer() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isOpen, closePanel, seedPrompt, seedKey, clearSeedPrompt } = useAdminAgentPanel();
  const [pageLabel, setPageLabel] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    void adminApi.getAgentPageContext(location.pathname).then((ctx) => {
      setPageLabel(ctx.label);
    });
  }, [isOpen, location.pathname]);

  if (location.pathname === "/admin/agents") {
    return null;
  }

  const handleNavigate = (path: string) => {
    closePanel();
    navigate(path);
  };

  return (
    <>
      {isOpen && (
        <button
          type="button"
          aria-label="关闭 AI 对话"
          className="fixed inset-0 z-30 bg-black/25"
          onClick={closePanel}
        />
      )}

      <div
        className={[
          "fixed z-40 flex flex-col overflow-hidden bg-white shadow-2xl ring-1 ring-gray-200 transition-transform duration-200",
          "bottom-0 left-0 right-0 h-[min(78vh,640px)] rounded-t-2xl",
          "sm:bottom-6 sm:left-auto sm:right-6 sm:h-[min(72vh,620px)] sm:w-[min(100vw-2rem,420px)] sm:rounded-2xl",
          isOpen ? "translate-y-0" : "pointer-events-none translate-y-full sm:translate-y-8 sm:opacity-0",
        ].join(" ")}
        aria-hidden={!isOpen}
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-gray-900">店长 AI 团队</p>
            <p className="truncate text-xs text-gray-500">
              {pageLabel ? `当前页面：${pageLabel}` : "嵌入式对话 · 无需离开本页"}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Link
              to="/admin/agents"
              onClick={closePanel}
              className="text-xs text-emerald-700 hover:underline"
            >
              全屏
            </Link>
            <button
              type="button"
              onClick={closePanel}
              className="rounded-lg px-2 py-1 text-sm text-gray-500 hover:bg-gray-100"
              aria-label="关闭"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 px-3 pb-3 pt-2">
          <AdminAgentChat
            compact
            entryPage={location.pathname}
            seedPrompt={seedPrompt}
            seedKey={seedKey}
            onSeedConsumed={clearSeedPrompt}
            onNavigate={handleNavigate}
          />
        </div>
      </div>
    </>
  );
}
