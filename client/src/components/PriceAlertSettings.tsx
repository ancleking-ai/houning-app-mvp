import { MpCell, MpCellGroup } from "./mp";

interface PriceAlertSettingsProps {
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => Promise<void>;
  disabled?: boolean;
}

export default function PriceAlertSettings({
  enabled,
  onEnabledChange,
  disabled = false,
}: PriceAlertSettingsProps) {
  const handleToggle = async () => {
    await onEnabledChange(!enabled);
  };

  return (
    <div>
      <MpCellGroup>
        <MpCell
          label="价格变动通知"
          desc="商品降价或进入特价时，通过小宁与通知中心提醒您"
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
      <p className="px-4 pb-3 text-wx-xs text-wx-secondary/80">
        关闭后仍可使用价格监控，但不会推送降价提醒。不影响客诉与清单通知。
      </p>
    </div>
  );
}
