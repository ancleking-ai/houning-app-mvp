import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AdminApiError, adminApi } from "../../api/admin";
import type { AdminChatSessionView, ChatMessage } from "../../types/api";
import {
  parseAssistantImageContent,
  parseAssistantVoiceContent,
} from "../../utils/assistantMessageContent";

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";
  const isHuman = Boolean(message.metadata.human_agent);

  if (message.content_type === "card") {
    return (
      <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
        <div className="max-w-[85%] rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          [卡片消息]
        </div>
      </div>
    );
  }

  if (message.content_type === "quick_replies") {
    return null;
  }

  if (message.content_type === "image") {
    const image = parseAssistantImageContent(message.content);
    return (
      <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
        <div
          className={[
            "max-w-[85%] rounded-lg px-3 py-2 text-sm",
            isUser ? "bg-emerald-600 text-white" : "bg-gray-100 text-gray-800",
          ].join(" ")}
        >
          {image?.image_url && (
            <img
              src={image.image_url}
              alt="会话图片"
              className="mb-2 max-h-40 rounded object-cover"
            />
          )}
          {image?.caption && <p>{image.caption}</p>}
          {!image?.image_url && <p>[图片消息]</p>}
        </div>
      </div>
    );
  }

  if (message.content_type === "voice") {
    const voice = parseAssistantVoiceContent(message.content);
    return (
      <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
        <div
          className={[
            "max-w-[85%] rounded-lg px-3 py-2 text-sm",
            isUser ? "bg-emerald-600 text-white" : "bg-gray-100 text-gray-800",
          ].join(" ")}
        >
          <p className="mb-1 text-[10px] opacity-80">语音</p>
          <p>{voice?.transcript ?? message.content}</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={[
          "max-w-[85%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap",
          isUser ? "bg-emerald-600 text-white" : "bg-gray-100 text-gray-800",
          isHuman ? "ring-2 ring-blue-300" : "",
        ].join(" ")}
      >
        {!isUser && isHuman && (
          <span className="mb-1 block text-[10px] font-medium text-blue-600">人工客服</span>
        )}
        {message.content}
      </div>
    </div>
  );
}

export default function AdminAssistantSessionPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [view, setView] = useState<AdminChatSessionView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    if (!sessionId) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setView(await adminApi.getAssistantSession(sessionId));
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleReply = async () => {
    if (!sessionId || !reply.trim() || sending) {
      return;
    }
    setSending(true);
    setError(null);
    try {
      await adminApi.replyAssistantSession(sessionId, reply.trim());
      setReply("");
      await load();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "发送失败");
    } finally {
      setSending(false);
    }
  };

  if (!sessionId) {
    return <p className="text-sm text-gray-500">缺少会话 ID</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link to="/admin/assistant" className="text-sm text-emerald-600">
          ← 返回收件箱
        </Link>
        <h2 className="text-lg font-semibold text-gray-900">小宁会话（只读 + 人工回复）</h2>
      </div>

      {loading && <p className="text-sm text-gray-500">加载中…</p>}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {view && (
        <>
          <div className="rounded-xl border border-gray-200 bg-white p-4 text-sm">
            <dl className="grid gap-2 sm:grid-cols-2">
              <div>
                <dt className="text-gray-500">会话 ID</dt>
                <dd className="font-mono text-xs">{view.session.session_id}</dd>
              </div>
              <div>
                <dt className="text-gray-500">会员</dt>
                <dd>{view.session.member_name ?? view.session.phone_masked ?? view.session.user_id}</dd>
              </div>
              <div>
                <dt className="text-gray-500">转人工</dt>
                <dd>{view.session.handoff_status === "human" ? "是" : "否"}</dd>
              </div>
              <div>
                <dt className="text-gray-500">消息数</dt>
                <dd>{view.session.message_count}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="max-h-[480px] space-y-3 overflow-y-auto">
              {view.messages
                .filter((m) => m.role === "user" || m.role === "assistant")
                .map((message) => (
                  <MessageBubble key={message.message_id} message={message} />
                ))}
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <h3 className="text-sm font-medium text-gray-900">人工回复</h3>
            <p className="mt-1 text-xs text-gray-500">
              发送后将进入 handoff 模式，小宁不再自动回复此会话。
            </p>
            <textarea
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              rows={3}
              placeholder="输入回复内容…"
              className="mt-3 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
            />
            <button
              type="button"
              disabled={sending || !reply.trim()}
              onClick={() => void handleReply()}
              className="mt-3 rounded-lg bg-emerald-600 px-4 py-2 text-sm text-white disabled:opacity-50"
            >
              {sending ? "发送中…" : "发送人工回复"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
