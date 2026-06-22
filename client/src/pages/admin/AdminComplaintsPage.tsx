import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AdminApiError, adminApi } from "../../api/admin";
import type {
  AdminComplaintTicket,
  ComplaintStatus,
} from "../../types/api";
import { formatPriceYuan } from "../../utils/price";
import ComplaintEvidenceGallery from "../../components/admin/ComplaintEvidenceGallery";

type FilterStatus = "pending" | "all";

const STATUS_LABEL: Record<ComplaintStatus, string> = {
  submitted: "已提交",
  pending_evidence: "待补凭证",
  pending_manager: "待店长",
  pending_human: "待人工",
  approved: "已批准",
  rejected: "已驳回",
  redeemed: "已核销",
  expired: "已过期",
  cancelled: "已撤销",
  closed: "已关闭",
};

const TYPE_LABEL: Record<string, string> = {
  damaged: "破损",
  spoiled: "变质",
  expired: "过期",
  wrong_item: "错发",
  short_weight: "缺斤",
  other: "其他",
};

export default function AdminComplaintsPage() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<FilterStatus>("pending");
  const [tickets, setTickets] = useState<AdminComplaintTicket[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<AdminComplaintTicket | null>(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [approveNote, setApproveNote] = useState("");
  const [revokeReason, setRevokeReason] = useState("");

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.getComplaints(filter === "pending" ? "pending" : undefined);
      setTickets(data.tickets);
      if (selectedId && !data.tickets.some((t) => t.ticket_id === selectedId)) {
        setSelectedId(data.tickets[0]?.ticket_id ?? null);
      } else if (!selectedId && data.tickets[0]) {
        setSelectedId(data.tickets[0].ticket_id);
      }
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [filter, selectedId]);

  const loadDetail = useCallback(async (ticketId: string) => {
    try {
      const data = await adminApi.getComplaint(ticketId);
      setSelected(data.ticket);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "加载详情失败");
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (selectedId) {
      void loadDetail(selectedId);
    } else {
      setSelected(null);
    }
  }, [selectedId, loadDetail]);

  const refresh = async () => {
    await loadList();
    if (selectedId) {
      await loadDetail(selectedId);
    }
  };

  const handleApprove = async () => {
    if (!selectedId) return;
    setActing(true);
    setMessage(null);
    setError(null);
    try {
      await adminApi.approveComplaint(selectedId, approveNote.trim() || undefined);
      setMessage("已批准并生成换货码");
      setApproveNote("");
      await refresh();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "批准失败");
    } finally {
      setActing(false);
    }
  };

  const handleReject = async () => {
    if (!selectedId || !rejectReason.trim()) {
      setError("请填写驳回原因");
      return;
    }
    setActing(true);
    setMessage(null);
    setError(null);
    try {
      await adminApi.rejectComplaint(selectedId, rejectReason.trim());
      setMessage("已驳回");
      setRejectReason("");
      await refresh();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "驳回失败");
    } finally {
      setActing(false);
    }
  };

  const handleRevoke = async () => {
    if (!selectedId || !revokeReason.trim()) {
      setError("请填写作废原因");
      return;
    }
    setActing(true);
    setMessage(null);
    setError(null);
    try {
      await adminApi.revokeComplaintCode(selectedId, revokeReason.trim());
      setMessage("换货码已作废");
      setRevokeReason("");
      await refresh();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "作废失败");
    } finally {
      setActing(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">客诉工单</h2>
          <p className="text-sm text-gray-500">审批、换货码；到店核销请用核销台</p>
          <Link to="/admin/redeem" className="text-sm font-medium text-emerald-600 underline">
            打开核销台 →
          </Link>
        </div>
        <div className="flex gap-2">
          {(["pending", "all"] as FilterStatus[]).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              className={[
                "rounded-full px-4 py-1.5 text-sm",
                filter === value ? "bg-emerald-600 text-white" : "bg-white text-gray-600 border border-gray-200",
              ].join(" ")}
            >
              {value === "pending" ? "待办" : "全部"}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {message && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{message}</p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-gray-200 bg-white">
          <div className="border-b border-gray-100 px-4 py-3 text-sm font-medium text-gray-700">
            工单列表 {loading ? "…" : `(${tickets.length})`}
          </div>
          <div className="max-h-[28rem] overflow-y-auto divide-y divide-gray-100">
            {tickets.length === 0 && !loading && (
              <p className="px-4 py-8 text-center text-sm text-gray-400">暂无工单</p>
            )}
            {tickets.map((ticket) => (
              <button
                key={ticket.ticket_id}
                type="button"
                onClick={() => setSelectedId(ticket.ticket_id)}
                className={[
                  "w-full px-4 py-3 text-left hover:bg-gray-50",
                  selectedId === ticket.ticket_id ? "bg-emerald-50" : "",
                ].join(" ")}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-gray-900">{ticket.product_name}</p>
                    <p className="text-xs text-gray-500">
                      {ticket.wechat_nickname ?? ticket.phone ?? ticket.user_id.slice(0, 8)} ·{" "}
                      {formatPriceYuan(ticket.claimed_amount_yuan)}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                    {STATUS_LABEL[ticket.status]}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-gray-500">{ticket.description}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                  {(ticket.evidence?.length ?? 0) > 0 ? (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700 ring-1 ring-emerald-100">
                      📷 {ticket.evidence!.length} 张凭证
                    </span>
                  ) : ticket.status === "pending_evidence" ? (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-700 ring-1 ring-amber-100">
                      缺凭证
                    </span>
                  ) : null}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          {selected ? (
            <div className="rounded-xl border border-gray-200 bg-white p-4">
              <h3 className="font-semibold text-gray-900">{selected.product_name}</h3>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-gray-500">类型</dt>
                  <dd>{TYPE_LABEL[selected.complaint_type] ?? selected.complaint_type}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-gray-500">状态</dt>
                  <dd>{STATUS_LABEL[selected.status]}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-gray-500">金额</dt>
                  <dd>{formatPriceYuan(selected.claimed_amount_yuan)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-gray-500">会员</dt>
                  <dd>{selected.wechat_nickname ?? selected.phone ?? selected.user_id}</dd>
                </div>
                {selected.redeem_code?.code && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-gray-500">换货码</dt>
                    <dd className="text-right">
                      <span className="font-mono font-semibold text-emerald-700">
                        {selected.redeem_code.code}
                      </span>
                      {selected.redeem_code.status === "active" && (
                        <Link
                          to={`/admin/redeem?code=${encodeURIComponent(selected.redeem_code.code)}`}
                          className="mt-1 block text-xs text-emerald-600 underline"
                        >
                          去核销台核销
                        </Link>
                      )}
                    </dd>
                  </div>
                )}
              </dl>
              <p className="mt-3 rounded-lg bg-gray-50 p-3 text-sm text-gray-700">
                {selected.description}
              </p>

              <ComplaintEvidenceGallery evidence={selected.evidence} />

              {(selected.evidence?.length ?? 0) === 0 &&
                ["pending_manager", "pending_human"].includes(selected.status) && (
                  <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    该工单暂无凭证照片，批准前请确认是否需会员补传或查看小宁对话中的图片。
                  </p>
                )}

              {selected.chat_session_id && (
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/admin/assistant/sessions/${selected.chat_session_id}`)
                    }
                    className="text-sm text-emerald-600 underline"
                  >
                    查看小宁对话并回复 →
                  </button>
                  <Link
                    to="/admin/assistant"
                    className="ml-3 text-sm text-gray-500 underline"
                  >
                    收件箱
                  </Link>
                </div>
              )}

              {["pending_manager", "pending_human"].includes(selected.status) && (
                <div className="mt-4 space-y-3 border-t border-gray-100 pt-4">
                  <input
                    value={approveNote}
                    onChange={(e) => setApproveNote(e.target.value)}
                    placeholder="批准备注（可选）"
                    className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => void handleApprove()}
                    className="w-full rounded-lg bg-emerald-600 py-2 text-sm text-white disabled:opacity-50"
                  >
                    批准并出码
                  </button>
                  <input
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="驳回原因"
                    className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => void handleReject()}
                    className="w-full rounded-lg border border-red-300 py-2 text-sm text-red-600 disabled:opacity-50"
                  >
                    驳回
                  </button>
                </div>
              )}

              {selected.redeem_code?.status === "active" && (
                <div className="mt-4 space-y-2 border-t border-gray-100 pt-4">
                  <input
                    value={revokeReason}
                    onChange={(e) => setRevokeReason(e.target.value)}
                    placeholder="作废原因"
                    className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => void handleRevoke()}
                    className="w-full rounded-lg border border-amber-300 py-2 text-sm text-amber-700 disabled:opacity-50"
                  >
                    作废换货码
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-gray-200 bg-white p-8 text-center text-sm text-gray-400">
              选择左侧工单查看详情
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
