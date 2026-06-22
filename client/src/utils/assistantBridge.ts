export const ASSISTANT_OPEN_EVENT = "houning:assistant-open";

export function dispatchOpenAssistant(context?: Record<string, unknown>): void {
  window.dispatchEvent(
    new CustomEvent(ASSISTANT_OPEN_EVENT, {
      detail: context ?? {},
    })
  );
}

export function parseAssistantCard(content: string): import("../types/api").AssistantCard | null {
  try {
    const parsed = JSON.parse(content) as import("../types/api").AssistantCard;
    if (!parsed?.card_type || !Array.isArray(parsed.actions)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseAssistantQuickReplies(
  content: string
): import("../types/api").AssistantQuickReply[] | null {
  try {
    const parsed = JSON.parse(content) as import("../types/api").AssistantQuickReply[];
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
