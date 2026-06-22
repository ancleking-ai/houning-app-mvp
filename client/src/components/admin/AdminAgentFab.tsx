import { useLocation } from "react-router-dom";
import { useAdminAgentPanel } from "../../context/AdminAgentPanelContext";

export default function AdminAgentFab() {
  const location = useLocation();
  const { isOpen, openPanel } = useAdminAgentPanel();

  if (location.pathname === "/admin/agents" || isOpen) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => openPanel()}
      className="fixed bottom-6 right-6 z-20 flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-3 text-sm font-medium text-white shadow-lg ring-2 ring-white active:bg-emerald-700"
      title="店长 AI 团队"
    >
      <span aria-hidden>🤖</span>
      AI 团队
    </button>
  );
}
