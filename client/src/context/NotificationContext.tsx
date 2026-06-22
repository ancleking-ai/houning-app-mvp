import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { useUser } from "./UserContext";
import type { AppNotification } from "../types/api";
import { dispatchOpenAssistant } from "../utils/assistantBridge";
import { showBrowserNotification } from "../utils/browserNotifications";

interface NotificationContextValue {
  notifications: AppNotification[];
  unreadCount: number;
  loading: boolean;
  refresh: () => Promise<void>;
  markRead: (notificationId: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  openNotification: (notification: AppNotification) => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

const POLL_INTERVAL_MS = 20_000;

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user } = useUser();
  const navigate = useNavigate();
  const userId = user?.user_id;

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const knownIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!userId) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    setLoading(true);
    try {
      const result = await api.getNotifications(userId);
      setNotifications(result.notifications);
      setUnreadCount(result.unread_count);

      if (!initializedRef.current) {
        for (const item of result.notifications) {
          knownIdsRef.current.add(item.notification_id);
        }
        initializedRef.current = true;
        return;
      }

      for (const item of result.notifications) {
        if (item.read_at || knownIdsRef.current.has(item.notification_id)) {
          continue;
        }
        knownIdsRef.current.add(item.notification_id);
        showBrowserNotification(item.title, {
          body: item.body,
          tag: item.notification_id,
        });
      }
    } catch {
      // keep previous state on transient failures
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    knownIdsRef.current = new Set();
    initializedRef.current = false;
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      return;
    }

    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refresh();
      }
    }, POLL_INTERVAL_MS);

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void refresh();
      }
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [userId, refresh]);

  const markRead = useCallback(
    async (notificationId: string) => {
      if (!userId) {
        return;
      }
      await api.markNotificationRead(userId, notificationId);
      setNotifications((prev) =>
        prev.map((item) =>
          item.notification_id === notificationId
            ? { ...item, read_at: new Date().toISOString() }
            : item
        )
      );
      setUnreadCount((count) => Math.max(0, count - 1));
    },
    [userId]
  );

  const markAllRead = useCallback(async () => {
    if (!userId) {
      return;
    }
    await api.markAllNotificationsRead(userId);
    const readAt = new Date().toISOString();
    setNotifications((prev) => prev.map((item) => ({ ...item, read_at: readAt })));
    setUnreadCount(0);
  }, [userId]);

  const openNotification = useCallback(
    async (notification: AppNotification) => {
      if (!notification.read_at) {
        await markRead(notification.notification_id);
      }

      if (notification.payload.assistant_open) {
        const context: Record<string, unknown> = {};
        if (notification.payload.assistant_notify) {
          context.assistant_notify = notification.payload.assistant_notify;
        }
        if (notification.payload.watch_id) {
          context.watch_id = notification.payload.watch_id;
        }
        if (notification.payload.ticket_id) {
          context.ticket_id = notification.payload.ticket_id;
        }
        dispatchOpenAssistant(context);
      }

      const path = notification.payload.link_path;
      if (path) {
        navigate(path);
      }
    },
    [markRead, navigate]
  );

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      loading,
      refresh,
      markRead,
      markAllRead,
      openNotification,
    }),
    [
      notifications,
      unreadCount,
      loading,
      refresh,
      markRead,
      markAllRead,
      openNotification,
    ]
  );

  return (
    <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error("useNotifications must be used within NotificationProvider");
  }
  return context;
}
