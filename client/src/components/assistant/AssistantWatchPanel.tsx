import { useCallback, useEffect, useState } from "react";
import { api } from "../../api/client";
import type { PriceWatch } from "../../types/api";
import { formatPriceYuan } from "../../utils/price";

interface AssistantWatchPanelProps {
  enabled: boolean;
}

export default function AssistantWatchPanel({ enabled }: AssistantWatchPanelProps) {
  const [watches, setWatches] = useState<PriceWatch[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!enabled) {
      setWatches([]);
      return;
    }
    setLoading(true);
    try {
      const data = await api.listPriceWatches("active");
      setWatches(data.watches.slice(0, 5));
    } catch {
      setWatches([]);
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!enabled || watches.length === 0) {
    return null;
  }

  return (
    <div className="border-b border-wx-border bg-wx-bg/80 px-3 py-2">
      <div className="mb-1 flex items-center justify-between">
        <p className="text-xs font-medium text-wx-secondary">
          我的监控 {loading ? "…" : `(${watches.length})`}
        </p>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {watches.map((watch) => (
          <div key={watch.watch_id} className="assistant-watch-chip shrink-0">
            <span className="block max-w-[8rem] truncate text-xs font-medium">
              {watch.product_name}
            </span>
            <span className="text-[10px] text-wx-secondary">
              {formatPriceYuan(watch.current_price ?? watch.baseline_price)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
