import type { ReactNode } from "react";

interface HouningClosingNoteCardProps {
  body: string;
  footer?: ReactNode;
  className?: string;
  unread?: boolean;
  onClick?: () => void;
}

export default function HouningClosingNoteCard({
  body,
  footer,
  className = "",
  unread = false,
  onClick,
}: HouningClosingNoteCardProps) {
  const content = (
    <>
      <div className="flex items-start gap-3">
        <span className="text-2xl" aria-hidden>
          💌
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="text-xs font-medium text-amber-800/80">厚宁想对您说</p>
            {unread && (
              <span className="h-2 w-2 shrink-0 rounded-full bg-wx-red" aria-label="未读" />
            )}
          </div>
          <p className="mt-2 text-sm leading-relaxed text-amber-950/90">{body}</p>
        </div>
      </div>
      {footer ?? (
        <p className="mt-3 text-[10px] leading-snug text-amber-800/60">
          饮食建议仅供参考，特殊体质请咨询医生。
        </p>
      )}
    </>
  );

  const shellClass = [
    "houning-closing-note overflow-hidden rounded-2xl bg-gradient-to-br from-amber-50 via-orange-50 to-rose-50 p-4 shadow-sm ring-1 ring-amber-100",
    unread ? "ring-2 ring-amber-200" : "",
    onClick ? "w-full text-left transition active:opacity-90" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={shellClass}>
        {content}
      </button>
    );
  }

  return <section className={shellClass}>{content}</section>;
}
