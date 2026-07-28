import type { AppNotification } from "../types/api";
import HouningClosingNoteCard from "./postPurchase/HouningClosingNoteCard";

interface HouningClosingNoteInboxItemProps {
  notification: AppNotification;
  timeLabel: string;
  onOpen: (notification: AppNotification) => void;
}

export default function HouningClosingNoteInboxItem({
  notification,
  timeLabel,
  onOpen,
}: HouningClosingNoteInboxItemProps) {
  return (
    <div className="px-4 py-2">
      <HouningClosingNoteCard
        body={notification.body}
        unread={!notification.read_at}
        onClick={() => onOpen(notification)}
        footer={
          <div className="mt-3 flex items-center justify-between gap-2 text-[10px] text-amber-800/60">
            <span>饮食建议仅供参考，特殊体质请咨询医生。</span>
            {notification.payload.link_path && (
              <span className="shrink-0 text-amber-900/70">查看菜谱 ›</span>
            )}
          </div>
        }
      />
      <p className="mt-1.5 px-1 text-wx-xs text-wx-secondary/70">
        {timeLabel} · 购后关怀
      </p>
    </div>
  );
}

function isHouningClosingNote(notification: AppNotification): boolean {
  return notification.event_type === "houning_closing_note";
}

export { isHouningClosingNote };
