import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AdminApiError, adminApi } from "../../api/admin";
import type {
  AdminAgentChatMessage,
  AdminAgentDefinition,
} from "../../types/api";

const STORAGE_KEY = "admin_agent_chat_v1";
const DEFAULT_PROMPTS = ["今日待办", "客诉待处理", "目录健康", "会员档案", "广场数据"];

function loadStoredMessages(): AdminAgentChatMessage[] {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AdminAgentChatMessage[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveMessages(messages: AdminAgentChatMessage[]) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-40)));
  } catch {
    /* ignore */
  }
}

interface AdminAgentChatProps {
  compact?: boolean;
  entryPage?: string;
  seedPrompt?: string | null;
  seedKey?: number;
  onSeedConsumed?: () => void;
  onNavigate?: (path: string) => void;
}

export default function AdminAgentChat({
  compact = false,
  entryPage,
  seedPrompt,
  seedKey = 0,
  onSeedConsumed,
  onNavigate,
}: AdminAgentChatProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const activeEntryPage = entryPage ?? location.pathname;
  const [agents, setAgents] = useState<AdminAgentDefinition[]>([]);
  const [llmProviderLabel, setLlmProviderLabel] = useState<string | null>(null);
  const [messages, setMessages] = useState<AdminAgentChatMessage[]>(loadStoredMessages);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pageLabel, setPageLabel] = useState<string | null>(null);
  const [quickPrompts, setQuickPrompts] = useState<string[]>(DEFAULT_PROMPTS);
  const bottomRef = useRef<HTMLDivElement>(null);
  const seededRef = useRef(false);
  const panelSeedHandledRef = useRef(0);

  useEffect(() => {
    void adminApi.getAgentTeam().then((data) => {
      setAgents(data.agents);
      setLlmProviderLabel(data.llm_configured ? data.llm_provider_label : null);
    });
  }, []);

  useEffect(() => {
    void adminApi.getAgentPageContext(activeEntryPage).then((ctx) => {
      setPageLabel(ctx.label);
      if (ctx.suggested_prompts.length > 0) {
        setQuickPrompts(ctx.suggested_prompts);
      }
    });
  }, [activeEntryPage]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const send = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || loading) return;

      const userMsg: AdminAgentChatMessage = {
        id: `u-${Date.now()}`,
        role: "user",
        content: trimmed,
      };

      setMessages((prev) => [...prev, userMsg]);
      setInput("");
      setLoading(true);
      setError(null);

      try {
        const history = [...messages, userMsg].slice(-8).map((m) => ({
          role: m.role,
          content: m.content,
        }));

        const reply = await adminApi.chatAgentTeam({
          message: trimmed,
          entry_page: activeEntryPage,
          history,
        });

        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            content: reply.content,
            agent_label: reply.agent_label,
            agent_emoji: reply.agent_emoji,
            quick_actions: reply.quick_actions,
            llm_used: reply.llm_used,
            llm_provider_label: reply.llm_provider_label,
          },
        ]);
      } catch (err) {
        setError(err instanceof AdminApiError ? err.message : "发送失败");
      } finally {
        setLoading(false);
      }
    },
    [loading, activeEntryPage, messages]
  );

  const handleQuickAction = useCallback(
    (path: string) => {
      if (onNavigate) {
        onNavigate(path);
        return;
      }
      navigate(path);
    },
    [navigate, onNavigate]
  );

  useEffect(() => {
    saveMessages(messages);
  }, [messages]);

  useEffect(() => {
    if (seedPrompt && seedKey > 0) {
      if (panelSeedHandledRef.current >= seedKey || loading) return;
      panelSeedHandledRef.current = seedKey;
      void send(seedPrompt);
      onSeedConsumed?.();
      return;
    }

    const routeSeedPrompt =
      typeof location.state === "object" &&
      location.state !== null &&
      "seedPrompt" in location.state &&
      typeof (location.state as { seedPrompt?: unknown }).seedPrompt === "string"
        ? (location.state as { seedPrompt: string }).seedPrompt
        : null;

    if (!routeSeedPrompt || seededRef.current || loading) return;
    seededRef.current = true;
    void send(routeSeedPrompt);
    navigate(location.pathname, { replace: true, state: null });
  }, [
    seedKey,
    seedPrompt,
    location.pathname,
    location.state,
    loading,
    navigate,
    send,
    onSeedConsumed,
  ]);

  const clearChat = () => {
    setMessages([]);
    sessionStorage.removeItem(STORAGE_KEY);
  };

  return (
    <div className={compact ? "flex h-full flex-col" : "space-y-4"}>
      {!compact && (
        <div className="rounded-xl border border-emerald-100 bg-emerald-50/80 p-4">
          <h2 className="text-lg font-semibold text-gray-900">店长 AI 团队</h2>
          <p className="mt-1 text-sm text-gray-600">
            6 位 AI 专员协助运营、客诉、商品菜谱、会员与广场管理。数据来自当前试点店后台。
            {llmProviderLabel && (
              <span className="mt-1 block text-emerald-700">
                已接入 {llmProviderLabel}
                {llmProviderLabel.includes("DeepSeek") ? " · 真实大模型回复" : ""}
              </span>
            )}
            {pageLabel && (
              <span className="mt-1 block text-emerald-700">
                当前页面「{pageLabel}」已接入上下文，可直接问本页相关问题。
              </span>
            )}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {agents.map((agent) => (
              <span
                key={agent.id}
                className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs text-gray-700 ring-1 ring-emerald-100"
                title={agent.role}
              >
                <span>{agent.emoji}</span>
                {agent.label}
              </span>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      <div
        className={[
          "flex flex-col bg-white",
          compact ? "min-h-0 h-full" : "rounded-xl border border-gray-200",
        ].join(" ")}
      >
        {!compact && (
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-2">
            <span className="text-sm font-medium text-gray-800">对话</span>
            <button
              type="button"
              onClick={clearChat}
              className="text-xs text-gray-500 hover:text-gray-700"
            >
              清空
            </button>
          </div>
        )}
        {compact && (
          <div className="flex items-center justify-end border-b border-gray-100 px-2 py-1.5">
            <button
              type="button"
              onClick={clearChat}
              className="text-xs text-gray-500 hover:text-gray-700"
            >
              清空对话
            </button>
          </div>
        )}

        <div
          className={[
            "space-y-3 overflow-y-auto p-4",
            compact ? "min-h-0 flex-1" : "max-h-[480px]",
          ].join(" ")}
        >
          {messages.length === 0 && (
            <p className="text-center text-sm text-gray-500">
              {pageLabel
                ? `在「${pageLabel}」可问：${quickPrompts.slice(0, 2).join("、")}`
                : "试试「今日待办」或点击下方快捷提问"}
            </p>
          )}

          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={[
                  "max-w-[90%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap",
                  message.role === "user"
                    ? "bg-emerald-600 text-white"
                    : "bg-gray-100 text-gray-800",
                ].join(" ")}
              >
                {message.role === "assistant" && message.agent_emoji && (
                  <span className="mb-1 block text-xs font-medium text-emerald-700">
                    {message.agent_emoji} {message.agent_label}
                    {message.llm_used && message.llm_provider_label && (
                      <span className="ml-1 font-normal text-gray-500">
                        · {message.llm_provider_label}
                      </span>
                    )}
                  </span>
                )}
                {message.content}
                {message.quick_actions && message.quick_actions.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {message.quick_actions.map((action) => (
                      <button
                        key={action.id}
                        type="button"
                        onClick={() => handleQuickAction(action.path)}
                        className="rounded-md bg-white px-2 py-1 text-xs text-emerald-700 ring-1 ring-emerald-200"
                      >
                        {action.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <p className="text-center text-xs text-gray-400">AI 团队思考中…</p>
          )}
          <div ref={bottomRef} />
        </div>

        <div className="border-t border-gray-100 p-3">
          <div className="mb-2 flex flex-wrap gap-1.5">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={loading}
                onClick={() => void send(prompt)}
                className="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-600 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send(input);
                }
              }}
              placeholder="问 AI 团队…"
              className="min-w-0 flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm"
            />
            <button
              type="button"
              disabled={loading || !input.trim()}
              onClick={() => void send(input)}
              className="shrink-0 rounded-lg bg-emerald-600 px-4 py-2 text-sm text-white disabled:opacity-50"
            >
              发送
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
