import type { AssistantQuickReply } from "../../types/api";

interface AssistantQuickRepliesProps {
  replies: AssistantQuickReply[];
  onReply: (reply: AssistantQuickReply) => void;
  disabled?: boolean;
}

export default function AssistantQuickReplies({
  replies,
  onReply,
  disabled = false,
}: AssistantQuickRepliesProps) {
  if (replies.length === 0) {
    return null;
  }

  return (
    <div className="mb-3 flex flex-wrap justify-start gap-2">
      {replies.map((reply) => (
        <button
          key={reply.id}
          type="button"
          disabled={disabled}
          onClick={() => onReply(reply)}
          className="assistant-quick-chip"
        >
          {reply.label}
        </button>
      ))}
    </div>
  );
}
