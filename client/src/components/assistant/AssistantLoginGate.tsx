import { useEffect } from "react";
import { MpButton } from "../mp";
import { useWechatLogin } from "../../hooks/useWechatLogin";
import type { User } from "../../types/api";

interface AssistantLoginGateProps {
  user: User | null;
  onUserUpdated: (user: User) => void;
  onClose: () => void;
  onSuccess: () => void;
}

export default function AssistantLoginGate({
  user,
  onUserUpdated,
  onClose,
  onSuccess,
}: AssistantLoginGateProps) {
  const { login, busy, error } = useWechatLogin(user, onUserUpdated);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  const handleLogin = async () => {
    const loggedIn = await login();
    if (loggedIn) {
      onSuccess();
    }
  };

  return (
    <div className="assistant-gate-overlay" role="dialog" aria-modal="true" aria-labelledby="assistant-gate-title">
      <div className="assistant-gate-panel">
        <h2 id="assistant-gate-title" className="text-xl font-medium text-wx-text">
          登录后可使用小宁
        </h2>
        <p className="mt-2 text-wx-sm leading-relaxed text-wx-secondary">
          小宁可以帮您规划清单、设置价格提醒和处理售后。请先微信登录。
        </p>
        <div className="mt-6 space-y-2">
          <MpButton block disabled={busy || !user} onClick={() => void handleLogin()}>
            {busy ? "登录中…" : "微信登录"}
          </MpButton>
          <MpButton variant="default" block disabled={busy} onClick={onClose}>
            暂不
          </MpButton>
        </div>
        {error && <p className="mt-3 text-center text-wx-xs text-wx-red">{error}</p>}
      </div>
    </div>
  );
}
