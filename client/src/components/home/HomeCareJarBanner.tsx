import { Link } from "react-router-dom";
import { useCallback, useEffect, useState } from "react";
import { api } from "../../api/client";
import { useUser } from "../../context/UserContext";
import { useCareLoopRefreshListener } from "../../hooks/useCareLoopRefreshListener";
import type { CareGoal, CareGoalTemplate } from "../../types/api";
import { careJarEmptyBannerSubtitle } from "../../utils/careJarCopy";
import { formatPriceYuan } from "../../utils/price";

const BANNER_SPARKS = [
  { left: "68%", top: "10%", delay: "0s", duration: "3.2s" },
  { left: "82%", top: "58%", delay: "0.8s", duration: "4s" },
  { left: "54%", top: "68%", delay: "0.3s", duration: "3.8s" },
];

export default function HomeCareJarBanner() {
  const { user } = useUser();
  const [goal, setGoal] = useState<CareGoal | null>(null);
  const [templates, setTemplates] = useState<CareGoalTemplate[]>([]);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(() => {
    if (!user?.user_id) {
      return;
    }
    void api
      .getCareSavingsOverview(user.user_id)
      .then((overview) => {
        setGoal(overview.active_goal);
        setTemplates(overview.templates);
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, [user?.user_id]);

  useEffect(() => {
    setLoaded(false);
    load();
  }, [load]);

  useCareLoopRefreshListener(load);

  if (!user?.user_id || !loaded) {
    return null;
  }

  const unlocked = goal?.status === "unlocked";
  const hasGoal = Boolean(goal);
  const linkTo = hasGoal ? "/care-jar" : "/care-jar/pick";

  let subtitle = careJarEmptyBannerSubtitle(templates);
  let cta: string | null = "设目标";
  if (unlocked) {
    subtitle = `送给${goal!.beneficiary_label}的礼物已攒满`;
    cta = "去换购";
  } else if (hasGoal) {
    subtitle = `送给${goal!.beneficiary_label} · ${goal!.title}`;
    cta = null;
  }

  return (
    <Link
      to={linkTo}
      className={[
        "home-care-jar-banner mx-3 mb-2 block overflow-hidden rounded-xl shadow-md",
        !hasGoal || unlocked ? "home-care-jar-banner--pulse" : "home-care-jar-banner--active",
      ].join(" ")}
    >
      <div className="home-care-jar-banner-shine" aria-hidden />
      <div className="home-care-jar-banner-ambience" aria-hidden>
        {BANNER_SPARKS.map((spark, index) => (
          <span
            key={index}
            className="home-care-jar-banner-spark"
            style={{
              left: spark.left,
              top: spark.top,
              animationDelay: spark.delay,
              animationDuration: spark.duration,
            }}
          >
            ✨
          </span>
        ))}
      </div>

      <div className="relative z-10 px-4 py-3 text-white">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-base" aria-hidden>
                🏺
              </span>
              <p className="text-sm font-bold">家庭 · 心意罐</p>
              {cta && <span className="home-care-jar-banner-cta">{cta}</span>}
            </div>
            <p className="mt-0.5 truncate text-[11px] opacity-90">{subtitle}</p>
          </div>
          {hasGoal && !unlocked && (
            <div className="shrink-0 text-right">
              <p className="text-lg font-bold leading-none">
                {goal!.progress_pct.toFixed(0)}%
              </p>
              <p className="mt-0.5 text-[10px] opacity-85">
                {formatPriceYuan(goal!.progress_yuan)}
              </p>
            </div>
          )}
          {unlocked && (
            <span className="shrink-0 text-2xl" aria-hidden>
              🎁
            </span>
          )}
        </div>

        {hasGoal && !unlocked && (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/25">
            <div
              className="h-full rounded-full bg-white/90 transition-all duration-500"
              style={{ width: `${Math.min(100, goal!.progress_pct)}%` }}
            />
          </div>
        )}
      </div>
    </Link>
  );
}
