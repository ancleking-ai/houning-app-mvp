import type { AppNotification } from "../types/api";
import { useNotifications } from "../context/NotificationContext";
import HouningClosingNoteInboxItem, {
  isHouningClosingNote,
} from "./HouningClosingNoteInboxItem";
import { MpCellGroup } from "./mp";

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" });
}

function channelLabel(notification: AppNotification): string {
  if (notification.channel === "mock_wechat") {
    return "微信";
  }
  return "应用内";
}

export default function NotificationInbox() {
  const { notifications, unreadCount, loading, markAllRead, openNotification } =
    useNotifications();

  if (loading && notifications.length === 0) {
    return <p className="px-4 py-3 text-center text-wx-sm text-wx-secondary">加载中...</p>;
  }

  if (notifications.length === 0) {
    return (
      <p className="px-4 py-6 text-center text-wx-sm text-wx-secondary">
        暂无通知，清单更新、储鲜提醒、购后关怀与关门前特价会出现在这里
      </p>
    );
  }

  return (
    <div>
      {unreadCount > 0 && (
        <div className="flex items-center justify-between px-4 pb-2">
          <span className="text-wx-xs text-wx-secondary">{unreadCount} 条未读</span>
          <button
            type="button"
            onClick={() => void markAllRead()}
            className="text-wx-xs text-pdd-red"
          >
            全部已读
          </button>
        </div>
      )}

      <div className="space-y-1">
        {notifications.map((notification) => {
          if (isHouningClosingNote(notification)) {
            return (
              <HouningClosingNoteInboxItem
                key={notification.notification_id}
                notification={notification}
                timeLabel={formatTime(notification.created_at)}
                onOpen={openNotification}
              />
            );
          }

          return (
            <MpCellGroup key={notification.notification_id}>
              <button
                type="button"
                onClick={() => void openNotification(notification)}
                className={[
                  "mp-cell w-full items-start py-3 text-left",
                  notification.read_at ? "" : "bg-pdd-pink/40",
                ].join(" ")}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="mp-cell-label">{notification.title}</span>
                    {!notification.read_at && (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-wx-red" />
                    )}
                  </div>
                  <p className="mt-1 text-wx-sm leading-relaxed text-wx-secondary">
                    {notification.body}
                  </p>
                  <p className="mt-1 text-wx-xs text-wx-secondary/70">
                    {formatTime(notification.created_at)} · {channelLabel(notification)}
                  </p>
                </div>
                {notification.payload.link_path && <span className="mp-cell-arrow">›</span>}
              </button>
            </MpCellGroup>
          );
        })}
      </div>
    </div>
  );
}
