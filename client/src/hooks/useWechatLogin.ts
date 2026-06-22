import { useCallback, useState } from "react";
import { api } from "../api/client";
import { setStoredSessionToken } from "../utils/storage";
import type { User } from "../types/api";

export function useWechatLogin(
  user: User | null,
  onUserUpdated: (user: User) => void
) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const login = useCallback(async (): Promise<User | null> => {
    if (!user) {
      setError("用户未初始化");
      return null;
    }

    setBusy(true);
    setError(null);

    try {
      const status = await api.getAuthStatus();
      const code =
        status.wechat_mode === "mock"
          ? `mock_${user.user_id.slice(0, 8)}`
          : prompt("请输入微信小程序 wx.login 返回的 code")?.trim();

      if (!code) {
        setError("已取消微信登录");
        return null;
      }

      const result = await api.loginWithWechat({
        code,
        merge_user_id: user.user_id,
      });

      setStoredSessionToken(result.session_token);
      onUserUpdated(result.user);
      return result.user;
    } catch (err) {
      setError(err instanceof Error ? err.message : "微信登录失败");
      return null;
    } finally {
      setBusy(false);
    }
  }, [user, onUserUpdated]);

  return { login, busy, error, clearError: () => setError(null) };
}
