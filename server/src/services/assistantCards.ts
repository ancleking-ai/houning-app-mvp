export type AssistantCardType =
  | "confirm_profile"
  | "confirm_elder_profile"
  | "confirm_delivery"
  | "confirm_reorder"
  | "price_watch_confirm"
  | "price_alert"
  | "complaint_ticket"
  | "complaint_redeem"
  | "price_watch_list"
  | "navigate";

export interface AssistantCardField {
  label: string;
  value: string;
}

export interface AssistantCardAction {
  id: string;
  label: string;
  style?: "primary" | "default" | "danger";
  disabled?: boolean;
}

export interface AssistantCard {
  card_type: AssistantCardType;
  title: string;
  subtitle?: string;
  fields: AssistantCardField[];
  actions: AssistantCardAction[];
  payload: Record<string, unknown>;
}

export interface AssistantQuickReply {
  id: string;
  label: string;
  action: "send_text" | "invoke_tool" | "open_url" | "dismiss";
  value?: string;
}

export function serializeCard(card: AssistantCard): string {
  return JSON.stringify(card);
}

export function parseCardContent(content: string): AssistantCard | null {
  try {
    const parsed = JSON.parse(content) as AssistantCard;
    if (!parsed || typeof parsed.card_type !== "string" || !Array.isArray(parsed.actions)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function serializeQuickReplies(replies: AssistantQuickReply[]): string {
  return JSON.stringify(replies);
}

export function parseQuickReplies(content: string): AssistantQuickReply[] | null {
  try {
    const parsed = JSON.parse(content) as AssistantQuickReply[];
    if (!Array.isArray(parsed)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
