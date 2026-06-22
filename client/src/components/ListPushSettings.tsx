import { useState } from "react";
import { MpCell, MpCellGroup } from "./mp";
import {
  getBrowserNotificationPermission,
  isBrowserNotificationSupported,
  requestBrowserNotificationPermission,
} from "../utils/browserNotifications";

interface ListPushSettingsProps {
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => Promise<void>;
  disabled?: boolean;
}

export default function ListPushSettings({
  enabled,
  onEnabledChange,
  disabled = false,
}: ListPushSettingsProps) {
  const [permission, setPermission] = useState(getBrowserNotificationPermission());
  const [requesting, setRequesting] = useState(false);

  const handleToggle = async () => {
    await onEnabledChange(!enabled);
  };

  const handleRequestPermission = async () => {
    setRequesting(true);
    try {
      const next = await requestBrowserNotificationPermission();
      setPermission(next);
    } finally {
      setRequesting(false);
    }
  };

  const permissionHint =
    permission === "granted"
      ? "浏览器通知已开启"
      : permission === "denied"
        ? "浏览器通知被拒绝，请在系统设置中允许"
        : permission === "unsupported"
          ? "当前浏览器不支持系统通知"
          : "可开启浏览器通知，后台也能收到提醒";

  return (
    <div>
      <MpCellGroup>
        <MpCell
          label="清单推送"
          desc="家庭成员清单/采购提醒，以及关门前特价推送（每日约关店前1小时）"
          extra={
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              disabled={disabled}
              onClick={() => void handleToggle()}
              className={[
                "relative h-7 w-12 rounded-full transition-colors",
                enabled ? "bg-pdd-red" : "bg-gray-300",
                disabled ? "opacity-60" : "",
              ].join(" ")}
            >
              <span
                className={[
                  "absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform",
                  enabled ? "translate-x-5" : "translate-x-0.5",
                ].join(" ")}
              />
            </button>
          }
        />
      </MpCellGroup>

      {isBrowserNotificationSupported() && permission !== "granted" && (
        <div className="px-4 pb-3">
          <button
            type="button"
            disabled={requesting || permission === "denied"}
            onClick={() => void handleRequestPermission()}
            className="mp-btn-default w-full"
          >
            {requesting ? "请求中…" : "开启浏览器通知"}
          </button>
        </div>
      )}

      <p className="px-4 pb-3 text-wx-xs text-wx-secondary">{permissionHint}</p>
      <p className="px-4 pb-3 text-wx-xs text-wx-secondary/80">
        MVP 使用模拟微信模板消息（服务端控制台可见发送记录），正式版可对接微信小程序订阅消息。
      </p>
    </div>
  );
}
