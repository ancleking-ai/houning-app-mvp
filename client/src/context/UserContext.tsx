import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api } from "../api/client";
import {
  clearStoredSessionToken,
  clearStoredUserId,
  getStoredUserId,
  getStoredSessionToken,
  setStoredUserId,
} from "../utils/storage";
import type { LayoutPreference, User } from "../types/api";

interface UserContextValue {
  user: User | null;
  familySize: number;
  layoutPreference: LayoutPreference;
  healthPreferences: string[];
  listPushEnabled: boolean;
  priceAlertEnabled: boolean;
  isElderMode: boolean;
  loading: boolean;
  error: string | null;
  updateFamilySize: (size: number) => Promise<void>;
  updateLayoutPreference: (layout: LayoutPreference) => Promise<void>;
  updateHealthPreferences: (preferences: string[]) => Promise<void>;
  updateListPushEnabled: (enabled: boolean) => Promise<void>;
  updatePriceAlertEnabled: (enabled: boolean) => Promise<void>;
  setUser: (user: User) => void;
  isWechatLoggedIn: boolean;
  retryInit: () => void;
}

const UserContext = createContext<UserContextValue | null>(null);

export function UserProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [initKey, setInitKey] = useState(0);

  const layoutPreference: LayoutPreference =
    user?.layout_preference === "elder" ? "elder" : "family";

  useEffect(() => {
    document.documentElement.setAttribute("data-layout", layoutPreference);
  }, [layoutPreference]);

  const initUser = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const token = getStoredSessionToken();
      if (token) {
        try {
          const authed = await api.getAuthMe();
          setStoredUserId(authed.user_id);
          setUser(authed);
          return;
        } catch {
          clearStoredSessionToken();
        }
      }

      const storedId = getStoredUserId();
      if (storedId) {
        try {
          const existing = await api.getUser(storedId);
          setUser(existing);
          return;
        } catch {
          clearStoredUserId();
        }
      }

      const created = await api.createUser(2);
      setStoredUserId(created.user_id);
      setUser(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : "用户初始化失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void initUser();
  }, [initUser, initKey]);

  const updateFamilySize = useCallback(
    async (size: number) => {
      if (!user) {
        return;
      }
      const updated = await api.patchUser(user.user_id, { family_size: size });
      setUser(updated);
    },
    [user]
  );

  const updateLayoutPreference = useCallback(
    async (layout: LayoutPreference) => {
      if (!user) {
        return;
      }
      const updated = await api.patchUser(user.user_id, {
        layout_preference: layout,
      });
      setUser(updated);
    },
    [user]
  );

  const updateHealthPreferences = useCallback(
    async (preferences: string[]) => {
      if (!user) {
        return;
      }
      const updated = await api.patchUser(user.user_id, {
        health_preferences: preferences,
      });
      setUser(updated);
    },
    [user]
  );

  const updateListPushEnabled = useCallback(
    async (enabled: boolean) => {
      if (!user) {
        return;
      }
      const updated = await api.patchUser(user.user_id, {
        list_push_enabled: enabled,
      });
      setUser(updated);
    },
    [user]
  );

  const updatePriceAlertEnabled = useCallback(
    async (enabled: boolean) => {
      if (!user) {
        return;
      }
      const updated = await api.patchUser(user.user_id, {
        price_alert_enabled: enabled,
      });
      setUser(updated);
    },
    [user]
  );

  const value = useMemo(
    () => ({
      user,
      familySize: user?.family_size ?? 2,
      layoutPreference,
      healthPreferences: user?.health_preferences ?? [],
      listPushEnabled: user?.list_push_enabled ?? true,
      priceAlertEnabled: user?.price_alert_enabled ?? true,
      isElderMode: layoutPreference === "elder",
      isWechatLoggedIn: user?.auth_provider === "wechat",
      loading,
      error,
      updateFamilySize,
      updateLayoutPreference,
      updateHealthPreferences,
      updateListPushEnabled,
      updatePriceAlertEnabled,
      setUser,
      retryInit: () => setInitKey((k) => k + 1),
    }),
    [
      user,
      layoutPreference,
      loading,
      error,
      updateFamilySize,
      updateLayoutPreference,
      updateHealthPreferences,
      updateListPushEnabled,
      updatePriceAlertEnabled,
    ]
  );

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
}

export function useUser() {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error("useUser must be used within UserProvider");
  }
  return context;
}
