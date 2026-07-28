import type { HouningClosingNote } from "./postPurchaseClosingNote.js";

export type ClosingNoteSourceType = "delivery_order" | "pos_purchase";

export interface PersistedClosingNote {
  closing_note: HouningClosingNote;
  source_type: ClosingNoteSourceType;
  source_ref: string;
  purchased_at: string;
}

export function parseHouningClosingNoteJson(raw: string | null | undefined): HouningClosingNote | null {
  if (!raw?.trim()) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<HouningClosingNote>;
    if (
      typeof parsed.theme !== "string" ||
      typeof parsed.praise !== "string" ||
      typeof parsed.insight !== "string" ||
      typeof parsed.closing !== "string" ||
      typeof parsed.full_text !== "string"
    ) {
      return null;
    }
    return {
      theme: parsed.theme as HouningClosingNote["theme"],
      praise: parsed.praise,
      insight: parsed.insight,
      tip: parsed.tip === null || typeof parsed.tip === "string" ? parsed.tip ?? null : null,
      closing: parsed.closing,
      full_text: parsed.full_text,
    };
  } catch {
    return null;
  }
}

export function serializeHouningClosingNote(note: HouningClosingNote): string {
  return JSON.stringify(note);
}
