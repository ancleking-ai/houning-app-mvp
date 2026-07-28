import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AdminApiError, adminApi } from "../../api/admin";
import { useAdminAgentPanel } from "../../context/AdminAgentPanelContext";
import type { AdminAgentChatReply } from "../../types/api";

export default function AdminAgentBriefingCard() {
  const navigate = useNavigate();
  const { openPanel } = useAdminAgentPanel();
  const [briefing, setBriefing] = useState<AdminAgentChatReply | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void adminApi
      .getAgentBriefing()
      .then(setBriefing)
      .catch((err) => {
        setError(err instanceof AdminApiError ? err.message : "加载失败");
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <section className="rounded-2xl border border-emerald-100 bg-gradient-to-br from-emerald-50 to-white p-4 shadow-sm ring-1 ring-emerald-100">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xl" aria-hidden>
              🎯
            </span>
            <h2 className="font-semibold text-gray-900">值班长 · 今日待办</h2>
          </div>
          <p className="mt-1 text-sm text-gray-600">
            AI 团队已汇总当前试点店优先事项，可在「AI 团队」继续追问各专员。
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openPanel({ seedPrompt: "今日待办" })}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white"
          >
            继续追问
          </button>
          <Link
            to="/admin/agents"
            className="rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-sm font-medium text-emerald-700"
          >
            全屏对话
          </Link>
        </div>
      </div>

      <div className="mt-3 rounded-xl bg-white/90 p-3 ring-1 ring-emerald-50">
        {loading && <p className="text-sm text-gray-500">值班长整理中…</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
        {briefing && (
          <>
            {briefing.llm_used && briefing.llm_provider_label && (
              <p className="mb-2 text-xs text-gray-500">{briefing.llm_provider_label} 生成</p>
            )}
            <p className="whitespace-pre-wrap text-sm text-gray-800">{briefing.content}</p>
            {briefing.quick_actions.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {briefing.quick_actions.map((action) => (
                  <button
                    key={action.id}
                    type="button"
                    onClick={() => navigate(action.path)}
                    className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 ring-1 ring-emerald-100"
                  >
                    {action.label}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
