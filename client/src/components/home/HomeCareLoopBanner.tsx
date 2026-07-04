import { Link } from "react-router-dom";
import type { CareLoopOverview } from "../../types/api";
import CoinSprite from "../checkin/CoinSprite";
import RollingCashAmount from "../checkin/RollingCashAmount";
import { formatPriceYuan } from "../../utils/price";

const BANNER_SPARKS = [
  { left: "58%", top: "-6px", size: 20, delay: "0s", duration: "3.6s" },
  { left: "72%", top: "52%", size: 16, delay: "0.6s", duration: "4.1s" },
  { left: "86%", top: "12%", size: 14, delay: "1.1s", duration: "3.5s" },
  { left: "48%", top: "70%", size: 12, delay: "0.35s", duration: "4.6s" },
];

export default function HomeCareLoopBanner({ overview }: { overview: CareLoopOverview }) {
  const goal = overview.jar.active_goal;
  const hasGoal = Boolean(goal);
  const unlocked = goal?.status === "unlocked";
  const checkedIn = overview.checkin.checked_in_today;
  const jarDisplay =
    overview.jar.progress_yuan > 0 ? overview.jar.progress_yuan : overview.jar.pending_yuan;

  let linkTo = "/cash-checkin";
  let cta: string | null = null;
  if (!checkedIn) {
    linkTo = "/cash-checkin";
    cta = "去签到";
  } else if (unlocked) {
    linkTo = "/care-jar";
    cta = "去换购";
  } else if (!hasGoal) {
    linkTo = "/care-jar/pick";
    cta = "设目标";
  } else {
    linkTo = "/care-jar";
  }

  const subtitle =
    !hasGoal || unlocked
      ? overview.jar.display_headline
      : checkedIn
        ? overview.jar.display_headline
        : overview.checkin.calendar_headline;

  return (
    <Link
      to={linkTo}
      className={[
        "home-care-loop-banner mx-3 mb-2 block overflow-hidden rounded-xl shadow-md",
        !checkedIn || unlocked || !hasGoal
          ? "home-care-loop-banner--pulse"
          : "home-care-loop-banner--active",
      ].join(" ")}
    >
      <div className="home-care-loop-banner-shine" aria-hidden />
      <div className="home-care-loop-banner-ambience" aria-hidden>
        {BANNER_SPARKS.map((spark, index) => (
          <div
            key={index}
            className="home-care-loop-banner-spark"
            style={{
              left: spark.left,
              top: spark.top,
              animationDelay: spark.delay,
              animationDuration: spark.duration,
            }}
          >
            <CoinSprite size={spark.size} />
          </div>
        ))}
      </div>

      <div className="relative z-10 px-4 py-3 text-white">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-base" aria-hidden>
                🏺
              </span>
              <p className="text-sm font-bold">{overview.copy.hub_title}</p>
              {cta && <span className="home-care-loop-banner-cta">{cta}</span>}
            </div>
            <p className="mt-0.5 line-clamp-2 text-[11px] opacity-90">{subtitle}</p>
            {hasGoal && !unlocked && (
              <p className="mt-0.5 text-[10px] opacity-80">
                连续 {overview.checkin.streak_days} 天 · {overview.copy.hub_checkin_cta}
                {checkedIn ? "已签" : "待签"}
              </p>
            )}
          </div>
          <div className="shrink-0 text-right">
            {hasGoal && !unlocked ? (
              <>
                <p className="text-lg font-bold leading-none">
                  {goal!.progress_pct.toFixed(0)}%
                </p>
                <RollingCashAmount value={jarDisplay} size="compact" />
              </>
            ) : jarDisplay > 0 ? (
              <div>
                <p className="text-[10px] opacity-80">心意罐</p>
                <RollingCashAmount value={jarDisplay} size="compact" />
              </div>
            ) : unlocked ? (
              <span className="text-2xl" aria-hidden>
                🎁
              </span>
            ) : (
              <div>
                <p className="text-[10px] opacity-80">心意券</p>
                <RollingCashAmount
                  value={overview.checkin.wallet_balance_yuan}
                  size="compact"
                />
              </div>
            )}
            {hasGoal && overview.checkin.wallet_balance_yuan > 0 && (
              <p className="mt-0.5 text-[10px] opacity-75">
                券 {formatPriceYuan(overview.checkin.wallet_balance_yuan)}
              </p>
            )}
          </div>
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
