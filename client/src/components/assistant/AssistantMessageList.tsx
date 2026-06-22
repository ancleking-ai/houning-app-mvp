import { useEffect, useRef } from "react";
import type { AssistantQuickReply, ChatMessage } from "../../types/api";
import { parseAssistantCard, parseAssistantQuickReplies } from "../../utils/assistantBridge";
import {
  parseAssistantImageContent,
  parseAssistantVoiceContent,
} from "../../utils/assistantMessageContent";
import AssistantCardView from "./AssistantCard";
import AssistantQuickReplies from "./AssistantQuickReplies";

interface AssistantMessageListProps {
  messages: ChatMessage[];
  loading?: boolean;
  isElderMode?: boolean;
  actingMessageId?: string | null;
  onCardAction?: (messageId: string, actionId: string) => void;
  onQuickReply?: (reply: AssistantQuickReply) => void;
  sending?: boolean;
}

function visibleMessages(messages: ChatMessage[]): ChatMessage[] {
  return messages.filter((m) => m.role === "user" || m.role === "assistant");
}

function UserMessageBody({ message }: { message: ChatMessage }) {
  if (message.content_type === "image") {
    const image = parseAssistantImageContent(message.content);
    const previewUrl =
      typeof message.metadata.preview_url === "string"
        ? message.metadata.preview_url
        : image?.image_url;
    return (
      <div className="space-y-2">
        {previewUrl && (
          <img
            src={previewUrl}
            alt="用户发送的图片"
            className="max-h-48 max-w-full rounded-lg object-cover"
          />
        )}
        {image?.caption && <p className="text-sm">{image.caption}</p>}
        {!previewUrl && <p className="text-sm">[图片消息]</p>}
      </div>
    );
  }

  if (message.content_type === "voice") {
    const voice = parseAssistantVoiceContent(message.content);
    const transcript =
      voice?.transcript ??
      (typeof message.metadata.transcript === "string"
        ? message.metadata.transcript
        : message.content);
    return (
      <div>
        <p className="mb-1 text-[10px] opacity-80">语音输入</p>
        <p>{transcript}</p>
      </div>
    );
  }

  return <>{message.content}</>;
}

export default function AssistantMessageList({
  messages,
  loading = false,
  isElderMode = false,
  actingMessageId = null,
  onCardAction,
  onQuickReply,
  sending = false,
}: AssistantMessageListProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const visible = visibleMessages(messages);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  if (loading && visible.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center p-6 text-wx-sm text-wx-secondary">
        小宁正在准备…
      </div>
    );
  }

  if (visible.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
        <p className={isElderMode ? "text-xl text-wx-text" : "text-wx-sm text-wx-text"}>
          您好，我是小宁
        </p>
        <p className="text-wx-xs text-wx-secondary">
          试试：「鸡蛋降到5块以下通知我」、发商品照片或按住麦克风说话
        </p>
      </div>
    );
  }

  return (
    <div className="assistant-message-list flex-1 overflow-y-auto px-3 py-3">
      {visible.map((message) => {
        const isUser = message.role === "user";

        if (!isUser && message.content_type === "quick_replies") {
          const replies = parseAssistantQuickReplies(message.content);
          if (!replies) {
            return null;
          }
          return (
            <AssistantQuickReplies
              key={message.message_id}
              replies={replies}
              disabled={sending}
              onReply={(reply) => onQuickReply?.(reply)}
            />
          );
        }

        const card = !isUser && message.content_type === "card" ? parseAssistantCard(message.content) : null;

        return (
          <div
            key={message.message_id}
            className={["mb-3 flex", isUser ? "justify-end" : "justify-start"].join(" ")}
          >
            <div
              className={[
                "assistant-bubble max-w-[92%] whitespace-pre-wrap break-words",
                isUser ? "assistant-bubble-user" : "assistant-bubble-assistant",
                card ? "assistant-bubble-card !p-0 !bg-transparent !shadow-none" : "",
                isElderMode ? "assistant-bubble-elder" : "",
              ].join(" ")}
            >
              {card ? (
                <AssistantCardView
                  card={card}
                  isElderMode={isElderMode}
                  acting={actingMessageId === message.message_id}
                  onAction={(actionId) => onCardAction?.(message.message_id, actionId)}
                />
              ) : isUser ? (
                <UserMessageBody message={message} />
              ) : (
                message.content
              )}
            </div>
          </div>
        );
      })}
      {loading && (
        <p className="text-center text-wx-xs text-wx-secondary">加载中…</p>
      )}
      <div ref={bottomRef} />
    </div>
  );
}
