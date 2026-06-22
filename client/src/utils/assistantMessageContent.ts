export interface AssistantImageContent {
  image_url: string;
  mime: string;
  caption?: string;
}

export interface AssistantVoiceContent {
  transcript: string;
  input_mode?: "voice";
  confidence?: number | null;
}

export function parseAssistantImageContent(content: string): AssistantImageContent | null {
  try {
    const parsed = JSON.parse(content) as unknown;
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

export function parseAssistantVoiceContent(content: string): AssistantVoiceContent | null {
  try {
    const parsed = JSON.parse(content) as unknown;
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
