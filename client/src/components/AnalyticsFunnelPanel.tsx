import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import { MpCell, MpCellGroup, MpPanel } from "./mp";
import type { AnalyticsSummary } from "../types/api";

export default function AnalyticsFunnelPanel() {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setSummary(await api.getAnalyticsSummary(7));
    } catch {
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <MpPanel title="近 7 日转化（试点）">
      {loading && <p className="px-4 py-3 text-wx-sm text-wx-secondary">加载中...</p>}
      {!loading && !summary && (
        <p className="px-4 py-3 text-wx-sm text-wx-secondary">暂无埋点数据</p>
      )}
      {!loading && summary && (
        <MpCellGroup>
          <MpCell
            label="选菜谱浏览"
            extra={<span>{summary.funnel.recipe_browse_views}</span>}
          />
          <MpCell
            label="加入做菜清单"
            extra={<span>{summary.funnel.recipe_added_to_list}</span>}
          />
          <MpCell
            label="生成清单"
            extra={<span>{summary.funnel.shopping_list_generated}</span>}
          />
          <MpCell
            label="按清单去选购"
            extra={<span>{summary.funnel.shopping_list_to_store}</span>}
          />
          <MpCell
            label="完成采购"
            extra={<span>{summary.funnel.purchase_completed}</span>}
          />
          <MpCell
            label="广场浏览"
            extra={<span>{summary.plaza_funnel?.feed_views ?? summary.totals.plaza_feed_viewed ?? 0}</span>}
          />
          <MpCell
            label="跟做 Tab"
            extra={<span>{summary.plaza_funnel?.follow_tab_views ?? 0}</span>}
          />
          <MpCell
            label="晒菜详情"
            extra={<span>{summary.plaza_funnel?.post_views ?? summary.totals.plaza_post_viewed ?? 0}</span>}
          />
          <MpCell
            label="同款清单"
            extra={<span>{summary.plaza_funnel?.same_list_added ?? summary.totals.plaza_same_list_added ?? 0}</span>}
          />
          <MpCell
            label="晒菜分享"
            extra={<span>{summary.plaza_funnel?.shared ?? summary.totals.plaza_post_shared ?? 0}</span>}
          />
        </MpCellGroup>
      )}
    </MpPanel>
  );
}
