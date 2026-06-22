import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { adminApi } from "../../api/admin";
import { useAdminAgentPanel } from "../../context/AdminAgentPanelContext";

const DEFAULT_PROMPTS = ["今日待办", "客诉待处理", "目录健康"];

export default function AdminAgentPageHint() {
  const location = useLocation();
  const { openPanel } = useAdminAgentPanel();
  const [pageLabel, setPageLabel] = useState<string | null>(null);
  const [prompts, setPrompts] = useState<string[]>(DEFAULT_PROMPTS);

  useEffect(() => {
    if (location.pathname === "/admin/agents" || location.pathname === "/admin/login") {
      return;
    }

    void adminApi.getAgentPageContext(location.pathname).then((ctx) => {
      setPageLabel(ctx.label);
      setPrompts(ctx.suggested_prompts.slice(0, 3));
    });
  }, [location.pathname]);

  if (location.pathname === "/admin/agents" || location.pathname === "/admin/login") {
    return null;
  }

  return (
    <div className="mx-auto max-w-5xl px-4 pb-2">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-100 bg-emerald-50/60 px-3 py-2 text-xs text-gray-600">
        <span>
          🤖 {pageLabel ? `在「${pageLabel}」可问 AI：` : "AI 团队可协助本页："}
        </span>
        {prompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => openPanel({ seedPrompt: prompt })}
            className="rounded-full bg-white px-2 py-0.5 text-emerald-700 ring-1 ring-emerald-100"
          >
            {prompt}
          </button>
        ))}
        <button
          type="button"
          onClick={() => openPanel()}
          className="ml-auto text-emerald-700 underline-offset-2 hover:underline"
        >
          打开对话
        </button>
        <Link
          to="/admin/agents"
          className="text-gray-500 underline-offset-2 hover:underline"
        >
          全屏
        </Link>
      </div>
    </div>
  );
}
