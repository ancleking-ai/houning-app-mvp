import { useEffect } from "react";
import { speakText, stopSpeaking } from "../../utils/speechSynthesis";

export interface ElderConfirmDialogProps {
  open: boolean;
  title: string;
  summary: string;
  primaryLabel: string;
  secondaryLabel?: string;
  extraLabel?: string;
  showReplay?: boolean;
  speakOnOpen?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  onExtra?: () => void;
}

export default function ElderConfirmDialog({
  open,
  title,
  summary,
  primaryLabel,
  secondaryLabel = "否",
  extraLabel,
  showReplay = false,
  speakOnOpen = false,
  onConfirm,
  onCancel,
  onExtra,
}: ElderConfirmDialogProps) {
  useEffect(() => {
    if (open && speakOnOpen && summary.trim()) {
      speakText(summary);
    }
    if (!open) {
      stopSpeaking();
    }
  }, [open, speakOnOpen, summary]);

  if (!open) {
    return null;
  }

  const dialogTitleId = "elder-confirm-dialog-title";

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end justify-center bg-black/50 p-4 sm:items-center"
      role="presentation"
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby={dialogTitleId}
      >
        <h2 id={dialogTitleId} className="text-xl font-bold text-gray-900">
          {title}
        </h2>
        <p className="mt-3 whitespace-pre-wrap text-lg leading-relaxed text-gray-800">{summary}</p>

        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            className="elder-btn-primary rounded-xl px-4 py-3 text-lg font-medium"
            onClick={() => {
              stopSpeaking();
              onConfirm();
            }}
          >
            {primaryLabel}
          </button>
          {extraLabel && onExtra && (
            <button
              type="button"
              className="elder-btn-secondary rounded-xl px-4 py-3 text-lg text-emerald-800"
              onClick={() => {
                stopSpeaking();
                onExtra();
              }}
            >
              {extraLabel}
            </button>
          )}
          <button
            type="button"
            className="elder-btn-secondary rounded-xl px-4 py-3 text-lg text-gray-800"
            onClick={() => {
              stopSpeaking();
              onCancel();
            }}
          >
            {secondaryLabel}
          </button>
          {showReplay && (
            <button
              type="button"
              className="rounded-xl px-4 py-2 text-base text-emerald-700"
              onClick={() => speakText(summary)}
            >
              再听一遍
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
