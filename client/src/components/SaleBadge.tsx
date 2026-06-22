import { useEffect, useState } from "react";
import { fetchSaleUpdatedAtLabel } from "../utils/saleUpdatedAt";

interface SaleBadgeProps {
  /** 已格式化的展示文案，如「今日 09:00 更新」；不传则自动拉取 inventory 同步时间 */
  updatedAtLabel?: string;
}

export default function SaleBadge({ updatedAtLabel }: SaleBadgeProps) {
  const [autoLabel, setAutoLabel] = useState<string | undefined>(updatedAtLabel);

  useEffect(() => {
    if (updatedAtLabel) {
      setAutoLabel(updatedAtLabel);
      return;
    }
    let cancelled = false;
    void fetchSaleUpdatedAtLabel().then((label) => {
      if (!cancelled) {
        setAutoLabel(label);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [updatedAtLabel]);

  const suffix = autoLabel ? ` · ${autoLabel}` : "";

  return (
    <span className="inline-flex shrink-0 items-center rounded px-1 py-px text-[10px] font-medium leading-tight text-wx-red ring-1 ring-wx-red/40">
      特价{suffix}
    </span>
  );
}
