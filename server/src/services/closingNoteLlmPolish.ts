import { CLOSING_NOTE_BRAND } from "../constants/closingNoteThemes.js";
import { getClosingNoteThemeLabel } from "../constants/closingNoteThemeDefs.js";
import { getClosingNoteConfig } from "./closingNoteConfig.js";
import { chatCompletionJson, isLlmConfigured } from "./llmChat.js";
import type { HouningClosingNote } from "./postPurchaseClosingNote.js";

interface LlmPolishPayload {
  praise?: string;
  insight?: string;
  tip?: string | null;
  closing?: string;
}

const MAX_FIELD_LEN = 240;

function joinNote(parts: string[]): string {
  return parts.filter(Boolean).join("");
}

function trimField(value: unknown, maxLen = MAX_FIELD_LEN): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  return trimmed.slice(0, maxLen);
}

function closingContainsBrand(text: string): boolean {
  return text.includes(CLOSING_NOTE_BRAND) || text.includes("厚宁");
}

function validatePolished(
  draft: LlmPolishPayload,
  original: HouningClosingNote
): HouningClosingNote | null {
  const praise = trimField(draft.praise);
  const insight = trimField(draft.insight);
  const closing = trimField(draft.closing);
  if (!praise || !insight || !closing || !closingContainsBrand(closing)) {
    return null;
  }

  let tip: string | null = null;
  if (original.tip === null) {
    tip = null;
  } else if (draft.tip === null) {
    tip = null;
  } else {
    tip = trimField(draft.tip, 320);
    if (!tip) {
      return null;
    }
  }

  return {
    theme: original.theme,
    praise,
    insight,
    tip,
    closing,
    full_text: joinNote([praise, insight, tip ?? "", closing]),
  };
}

export function isClosingNoteLlmPolishEnabled(): boolean {
  return getClosingNoteConfig().llm_polish_enabled && isLlmConfigured();
}

export async function polishHouningClosingNote(
  note: HouningClosingNote
): Promise<HouningClosingNote> {
  if (!isClosingNoteLlmPolishEnabled()) {
    return note;
  }

  const themeLabel = getClosingNoteThemeLabel(note.theme);
  const system = [
    "你是厚宁生活超市的文案编辑，负责润色购后关怀语。",
    "必须保留四段结构：赞颂掌勺人、订单洞察、可选小建议、厚宁收口。",
    "不得编造订单中没有的信息，不得改变人称与事实（姓名、商品、数量等）。",
    "语气温暖、口语化、简短，每段 1–2 句。",
    `收口必须包含「${CLOSING_NOTE_BRAND}」或「厚宁」。`,
    "仅返回 JSON：{\"praise\":\"\",\"insight\":\"\",\"tip\":null或字符串,\"closing\":\"\"}。",
  ].join("\n");

  const user = [
    `主题：${themeLabel}`,
    "请在不改变事实的前提下微调以下文案，使其更自然：",
    JSON.stringify(
      {
        praise: note.praise,
        insight: note.insight,
        tip: note.tip,
        closing: note.closing,
      },
      null,
      2
    ),
  ].join("\n");

  const draft = await chatCompletionJson<LlmPolishPayload>({ system, user });
  if (!draft) {
    return note;
  }

  return validatePolished(draft, note) ?? note;
}
