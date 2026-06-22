import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, ApiError } from "../api/client";
import { ErrorState, LoadingState } from "../components/AsyncState";
import { MpPage } from "../components/mp";
import type { PlazaBadgeType, PlazaLeaderboardEntry, PlazaLeaderboardMeta } from "../types/api";

const BADGE_TABS: { type: PlazaBadgeType; label: string; hint: string }[] = [
  { type: "chef", label: "厨神", hint: "本周获赞最多" },
  { type: "frugal", label: "勤俭持家", hint: "本周被收藏最多" },
  { type: "filial", label: "孝子贤孙", hint: "本月「适合老人」评论最多" },
];

export default function PlazaLeaderboardPage() {
  const navigate = useNavigate();
  const [type, setType] = useState<PlazaBadgeType>("chef");
  const [meta, setMeta] = useState<PlazaLeaderboardMeta | null>(null);
  const [entries, setEntries] = useState<PlazaLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getPlazaLeaderboard(type);
      setMeta(data.meta);
      setEntries(data.entries);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [type]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeTab = BADGE_TABS.find((tab) => tab.type === type);

  return (
    <MpPage>
      <header className="flex items-center justify-between border-b border-gray-200 bg-white px-4 py-3">
        <button type="button" onClick={() => navigate(-1)} className="text-sm text-gray-600">
          返回
        </button>
        <h1 className="text-base font-semibold text-gray-900">荣誉榜单</h1>
        <span className="w-8" />
      </header>

      <div className="flex gap-2 overflow-x-auto border-b border-gray-100 bg-white px-4 py-2">
        {BADGE_TABS.map((tab) => (
          <button
            key={tab.type}
            type="button"
            onClick={() => setType(tab.type)}
            className={[
              "shrink-0 rounded-full px-3 py-1 text-sm",
              type === tab.type ? "bg-pdd-red text-white" : "bg-gray-100 text-gray-600",
            ].join(" ")}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {meta && (
        <div className="border-b border-gray-100 bg-pdd-pink px-4 py-3 text-xs text-pdd-red">
          <p>
            {activeTab?.hint} · 周期 {meta.period_key}
            {meta.period === "week" ? "（周）" : "（月）"}
          </p>
          <p className="mt-1 text-pdd-red/80">
            {meta.settled ? "本期已结算，Top3 已授予称号并发放券" : "实时排名，店长可在后台结算"}
          </p>
        </div>
      )}

      {loading && <LoadingState text="加载榜单..." />}
      {!loading && error && <ErrorState message={error} onRetry={() => void load()} />}

      {!loading && !error && entries.length === 0 && (
        <div className="px-4 py-16 text-center text-sm text-gray-500">本期暂无排名数据</div>
      )}

      {!loading && !error && entries.length > 0 && (
        <ol className="divide-y divide-gray-100 pb-safe-nav">
          {entries.map((entry) => (
            <li key={entry.user_id} className="flex items-center gap-3 bg-white px-4 py-3">
              <span
                className={[
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
                  entry.rank <= 3 ? "bg-amber-100 text-amber-700" : "bg-gray-100 text-gray-600",
                ].join(" ")}
              >
                {entry.rank}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-gray-900">
                  {entry.display_name}
                  {entry.badge_label && (
                    <span className="ml-2 rounded-full bg-pdd-pink px-2 py-0.5 text-xs text-pdd-red">
                      {entry.badge_label}
                    </span>
                  )}
                </p>
                <p className="text-xs text-gray-400">互动分 </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </MpPage>
  );
}
