import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AdminApiError, adminApi } from "../../api/admin";
import type { AdminAssistantInboxItem } from "../../types/api";

type InboxFilter = "queue" | "human" | "all";

const FILTER_LABEL: Record<InboxFilter, string> = {
  queue: "待处理",
  human: "人工中",
  all: "全部",
};

const REASON_LABEL: Record<AdminAssistantInboxItem["reasons"][number], string> = {
  complaint_pending_human: "客诉待人工",
  handoff_pending: "待接入",
  handoff_awaiting_reply: "待回复",
};

const HANDOFF_LABEL: Record<string, string> = {
  none: "自动",
  pending: "待接入",
  human: "人工中",
};

export default function AdminAssistantInboxPage() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<InboxFilter>("queue");
  const [items, setItems] = useState<AdminAssistantInboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.getAssistantInbox(filter);
      setItems(data.items);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">人工会话收件箱</h2>
          <p className="text-sm text-gray-500">
            汇总客诉转人工、待接入与待回复的小宁会话
          </p>
        </div>
        <div className="flex gap-2">
          {(Object.keys(FILTER_LABEL) as InboxFilter[]).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              className={[
                "rounded-full px-4 py-1.5 text-sm",
                filter === value
                  ? "bg-emerald-600 text-white"
                  : "bg-white text-gray-600 border border-gray-200",
              ].join(" ")}
            >
              {FILTER_LABEL[value]}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-gray-200 bg-white">
        <div className="border-b border-gray-100 px-4 py-3 text-sm font-medium text-gray-700">
          会话列表 {loading ? "…" : `(${items.length})`}
        </div>
        <div className="divide-y divide-gray-100">
          {!loading && items.length === 0 && (
            <p className="px-4 py-10 text-center text-sm text-gray-400">
              {filter === "queue" ? "暂无待处理人工会话" : "暂无会话"}
            </p>
          )}
          {items.map((item) => (
            <button
              key={item.session_id}
              type="button"
              onClick={() => navigate(`/admin/assistant/sessions/${item.session_id}`)}
              className="w-full px-4 py-3 text-left hover:bg-gray-50"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-gray-900">
                    {item.member_name ?? item.phone_masked ?? item.user_id.slice(0, 8)}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-sm text-gray-600">
                    {item.last_message_preview || "（无消息预览）"}
                  </p>
                  {item.complaint_product_name && (
                    <p className="mt-1 text-xs text-amber-700">
                      关联客诉：{item.complaint_product_name}
                      {item.complaint_ticket_id && (
                        <Link
                          to="/admin/complaints"
                          onClick={(event) => event.stopPropagation()}
                          className="ml-2 text-emerald-700 underline"
                        >
                          去客诉
                        </Link>
                      )}
                    </p>
                  )}
                </div>
                <div className="shrink-0 text-right">
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                    {HANDOFF_LABEL[item.handoff_status] ?? item.handoff_status}
                  </span>
                  <p className="mt-1 text-[11px] text-gray-400">
                    {new Date(item.last_message_at).toLocaleString()}
                  </p>
                </div>
              </div>
              {item.reasons.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {item.reasons.map((reason) => (
                    <span
                      key={reason}
                      className={[
                        "rounded-full px-2 py-0.5 text-[11px]",
                        reason === "handoff_awaiting_reply" || reason === "complaint_pending_human"
                          ? "bg-red-50 text-red-700 ring-1 ring-red-100"
                          : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100",
                      ].join(" ")}
                    >
                      {REASON_LABEL[reason]}
                    </span>
                  ))}
                </div>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
