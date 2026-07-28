import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, ApiError } from "../api/client";
import { ErrorState, LoadingState } from "../components/AsyncState";
import { MpPage } from "../components/mp";
import { useUser } from "../context/UserContext";
import type { MemberBadge } from "../types/api";

type BadgeTab = "care" | "plaza";

function badgeSubtitle(badge: MemberBadge): string {
  if (badge.badge_type.startsWith("care_")) {
    if (badge.period_key === "lifetime") {
      return "永久荣誉";
    }
    if (badge.badge_type === "care_saver_month") {
      return `${badge.period_key} · 顾家达人 Top ${badge.rank}`;
    }
    if (badge.badge_type === "care_streak_7") {
      return "连续 7 天签到进罐";
    }
    return `周期 ${badge.period_key}`;
  }
  return `Top ${badge.rank} · 周期 ${badge.period_key}`;
}

export default function PlazaBadgesPage() {
  const navigate = useNavigate();
  const { user, loading: userLoading } = useUser();
  const [tab, setTab] = useState<BadgeTab>("care");
  const [badges, setBadges] = useState<MemberBadge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api.getPlazaUserBadges(user.user_id, tab);
      setBadges(data.badges);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [user, tab]);

  useEffect(() => {
    if (userLoading) {
      return;
    }
    if (!user) {
      setLoading(false);
      return;
    }
    void load();
  }, [load, user, userLoading]);

  const emptyCareCopy =
    "设心意目标、每日签到进罐、换购礼物，解锁顾家成就";
  const emptyPlazaCopy = "多晒菜、多互动，登上广场荣誉榜单";

  return (
    <MpPage>
      <header className="flex items-center justify-between border-b border-gray-200 bg-white px-4 py-3">
        <button type="button" onClick={() => navigate(-1)} className="text-sm text-gray-600">
          返回
        </button>
        <h1 className="text-base font-semibold text-gray-900">我的荣誉</h1>
        <button
          type="button"
          onClick={() => navigate("/plaza/leaderboard")}
          className="text-sm text-pdd-red"
        >
          榜单
        </button>
      </header>

      <div className="flex border-b border-gray-100 bg-white px-4">
        <button
          type="button"
          className={[
            "flex-1 py-3 text-sm font-medium",
            tab === "care" ? "border-b-2 border-rose-500 text-rose-600" : "text-gray-500",
          ].join(" ")}
          onClick={() => setTab("care")}
        >
          顾家成就
        </button>
        <button
          type="button"
          className={[
            "flex-1 py-3 text-sm font-medium",
            tab === "plaza" ? "border-b-2 border-pdd-red text-pdd-red" : "text-gray-500",
          ].join(" ")}
          onClick={() => setTab("plaza")}
        >
          广场荣誉
        </button>
      </div>

      {!user && !userLoading && (
        <div className="px-4 py-16 text-center text-sm text-gray-500">请先进入 App 完成用户初始</div>
      )}

      {user && loading && <LoadingState text="加载徽章..." />}
      {user && !loading && error && (
        <ErrorState message={error} onRetry={() => void load()} />
      )}

      {user && !loading && !error && badges.length === 0 && (
        <div className="px-4 py-16 text-center">
          <p className="text-sm text-gray-500">还没有获得{tab === "care" ? "顾家" : "广场"}徽章</p>
          <p className="mt-1 text-xs text-gray-400">
            {tab === "care" ? emptyCareCopy : emptyPlazaCopy}
          </p>
          <button
            type="button"
            onClick={() => navigate(tab === "care" ? "/care-jar" : "/plaza/leaderboard")}
            className="mt-4 rounded-lg bg-pdd-red px-4 py-2 text-sm text-white"
          >
            {tab === "care" ? "去心意罐" : "查看榜单"}
          </button>
        </div>
      )}

      {user && !loading && !error && badges.length > 0 && (
        <ul className="divide-y divide-gray-100 pb-safe-nav">
          {badges.map((badge) => (
            <li key={badge.badge_id} className="bg-white px-4 py-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-base font-semibold text-gray-900">{badge.badge_label}</p>
                  <p className="mt-1 text-sm text-gray-600">{badgeSubtitle(badge)}</p>
                  {badge.period_key !== "lifetime" && (
                    <p className="mt-1 text-xs text-gray-400">
                      有效期至 {new Date(badge.expires_at).toLocaleDateString()}
                    </p>
                  )}
                </div>
                {badge.is_active && (
                  <span className="rounded-full bg-pdd-pink px-2 py-1 text-xs text-pdd-red">
                    佩戴中
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </MpPage>
  );
}
