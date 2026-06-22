import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import { MpCell, MpCellGroup } from "./mp";
import type { ChatSession } from "../types/api";
import { useAssistant } from "../context/AssistantContext";

function formatSessionTime(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) {
    return date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString("zh-CN", { month: "short", day: "numeric" });
}

interface AssistantHistorySectionProps {
  enabled: boolean;
}

export default function AssistantHistorySection({ enabled }: AssistantHistorySectionProps) {
  const { openSession } = useAssistant();
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!enabled) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api.listAssistantSessions(20);
      setSessions(data.sessions);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!enabled) {
    return (
      <p className="px-4 pb-3 text-wx-xs text-wx-secondary">
        微信登录后可查看与小宁的完整对话历史。
      </p>
    );
  }

  if (loading && sessions.length === 0) {
    return <p className="px-4 pb-3 text-wx-xs text-wx-secondary">加载对话历史…</p>;
  }

  if (error) {
    return (
      <div className="px-4 pb-3">
        <p className="text-wx-xs text-wx-red">{error}</p>
        <button type="button" className="mt-2 text-wx-xs text-pdd-red" onClick={() => void load()}>
          重试
        </button>
      </div>
    );
  }

  if (sessions.length === 0) {
    return (
      <p className="px-4 pb-3 text-wx-xs text-wx-secondary">还没有与小宁的对话，点击右下角小宁开始聊天。</p>
    );
  }

  return (
    <MpCellGroup>
      {sessions.map((session) => (
        <MpCell
          key={session.session_id}
          label={session.last_message_preview || "对话记录"}
          desc={`${formatSessionTime(session.last_message_at)} · ${session.message_count} 条消息`}
          arrow
          onClick={() => void openSession(session.session_id)}
        />
      ))}
    </MpCellGroup>
  );
}
