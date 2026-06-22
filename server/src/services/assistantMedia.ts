import { listChatMessages } from "./chatSessions.js";
import { saveChatImage } from "../utils/chatImage.js";

export interface ChatImageMessageContent {
  image_url: string;
  mime: string;
  caption?: string;
}

export interface ChatVoiceMessageContent {
  transcript: string;
  input_mode: "voice";
  confidence?: number | null;
}

export interface ImageUploadPayload {
  image_base64: string;
  content_type: string;
  caption?: string;
}

export function parseImageUploadPayload(raw: string): ImageUploadPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    throw new Error("图片消息格式无效");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("图片消息格式无效");
  }

  const payload = parsed as Record<string, unknown>;
  if (typeof payload.image_base64 !== "string" || !payload.image_base64.trim()) {
    throw new Error("image_base64 必填");
  }
  if (typeof payload.content_type !== "string" || !payload.content_type.trim()) {
    throw new Error("content_type 必填");
  }

  return {
    image_base64: payload.image_base64.trim(),
    content_type: payload.content_type.trim(),
    caption: typeof payload.caption === "string" ? payload.caption.trim() : undefined,
  };
}

export function parseVoiceMessageContent(raw: string): ChatVoiceMessageContent {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    throw new Error("语音消息格式无效");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("语音消息格式无效");
  }

  const payload = parsed as Record<string, unknown>;
  const transcript =
    typeof payload.transcript === "string" ? payload.transcript.trim() : "";
  if (!transcript) {
    throw new Error("transcript 必填");
  }

  return {
    transcript,
    input_mode: "voice",
    confidence:
      typeof payload.confidence === "number" && Number.isFinite(payload.confidence)
        ? payload.confidence
        : null,
  };
}

export function parseStoredImageContent(raw: string): ChatImageMessageContent | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const payload = parsed as Record<string, unknown>;
    if (typeof payload.image_url !== "string") {
      return null;
    }
    return {
      image_url: payload.image_url,
      mime: typeof payload.mime === "string" ? payload.mime : "image/jpeg",
      caption: typeof payload.caption === "string" ? payload.caption : undefined,
    };
  } catch {
    return null;
  }
}

export function parseStoredVoiceContent(raw: string): ChatVoiceMessageContent | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const payload = parsed as Record<string, unknown>;
    if (typeof payload.transcript !== "string") {
      return null;
    }
    return {
      transcript: payload.transcript,
      input_mode: "voice",
      confidence:
        typeof payload.confidence === "number" ? payload.confidence : null,
    };
  } catch {
    return null;
  }
}

export function persistChatImageMessage(input: {
  session_id: string;
  message_id: string;
  upload: ImageUploadPayload;
}): string {
  const image_url = saveChatImage({
    session_id: input.session_id,
    message_id: input.message_id,
    image_base64: input.upload.image_base64,
    content_type: input.upload.content_type,
  });

  const stored: ChatImageMessageContent = {
    image_url,
    mime: input.upload.content_type,
    ...(input.upload.caption ? { caption: input.upload.caption } : {}),
  };
  return JSON.stringify(stored);
}

export function listChatSessionImageUrls(sessionId: string, userId: string): string[] {
  const messages = listChatMessages(sessionId, userId, { limit: 100 });
  const urls: string[] = [];
  for (const message of messages) {
    if (message.role !== "user" || message.content_type !== "image") {
      continue;
    }
    const image = parseStoredImageContent(message.content);
    if (image?.image_url) {
      urls.push(image.image_url);
    }
  }
  return urls.slice(-3);
}

export function resolveUserMessageForReply(input: {
  content_type: string;
  content: string;
}): {
  effectiveText: string;
  hasImage: boolean;
  imageCaption?: string;
  inputMode: "text" | "image" | "voice";
} {
  if (input.content_type === "voice") {
    const voice = parseStoredVoiceContent(input.content);
    return {
      effectiveText: voice?.transcript ?? input.content,
      hasImage: false,
      inputMode: "voice",
    };
  }

  if (input.content_type === "image") {
    const image = parseStoredImageContent(input.content);
    const caption = image?.caption?.trim() ?? "";
    return {
      effectiveText: caption || "用户发送了一张图片",
      hasImage: Boolean(image?.image_url),
      imageCaption: caption || undefined,
      inputMode: "image",
    };
  }

  return {
    effectiveText: input.content.trim(),
    hasImage: false,
    inputMode: "text",
  };
}
