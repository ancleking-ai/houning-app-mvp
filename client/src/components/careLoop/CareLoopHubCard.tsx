import { Link } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { api } from "../../api/client";
import { useUser } from "../../context/UserContext";
import type { CareLoopOverview, CareSavingsCreditResult } from "../../types/api";
import { careLoopHubHeadline, careLoopHubSubline } from "../../utils/careLoopCopy";
import { formatPriceYuan } from "../../utils/price";
import { trackEvent } from "../../utils/analytics";

interface CareLoopHubCardProps {
  purchaseCredit?: CareSavingsCreditResult | null;
  sourceRef?: string | null;
  sourceType?: "delivery_order" | "pos_purchase" | null;
  className?: string;
}

export default function CareLoopHubCard({
  purchaseCredit,
  sourceRef,
  sourceType,
  className = "",
}: CareLoopHubCardProps) {
  const { user } = useUser();
  const [overview, setOverview] = useState<CareLoopOverview | null>(null);
  const [loading, setLoading] = useState(Boolean(user?.user_id));
  const trackedView = useRef(false);

  useEffect(() => {
    if (!user?.user_id) {
      setOverview(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    void api
      .getCareLoopOverview(user.user_id)
      .then((data) => {
        if (!cancelled) {
          setOverview(data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setOverview(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user?.user_id]);

  useEffect(() => {
    if (trackedView.current || loading) {
      return;
    }
    if (overview && !overview.enabled) {
      return;
    }
    const hasGoal = Boolean(overview?.jar.active_goal ?? purchaseCredit?.active_goal);
    const credited =
      purchaseCredit?.credited_yuan ?? overview?.jar.progress_yuan ?? 0;
    trackEvent("care_loop_hub_view", {
      has_goal: hasGoal,
      credited_yuan: credited,
      entry: "post_purchase",
    });
    trackedView.current = true;
  }, [loading, overview, purchaseCredit]);

  if (loading) {
    return null;
  }

  if (overview && !overview.enabled) {
    return null;
  }

  const activeGoal = overview?.jar.active_goal ?? purchaseCredit?.active_goal ?? null;
  const orderSaved = purchaseCredit?.order_saved_yuan ?? 0;

  const headline = careLoopHubHeadline(overview, purchaseCredit);
  const subline = careLoopHubSubline(overview);
  const hubTitle = overview?.copy.hub_title ?? "为家人攒心意";
  const checkinCta = overview?.copy.hub_checkin_cta ?? "每日心意";
  const jarCta = overview?.copy.hub_jar_cta ?? "心意罐";
  const goalCta = overview?.copy.hub_goal_cta ?? "设心意目标";

  const pickLink =
    sourceRef && sourceType
      ? `/care-jar/pick?source_type=${sourceType}&source_ref=${encodeURIComponent(sourceRef)}`
      : "/care-jar/pick";

  const progressPct = activeGoal?.progress_pct ?? overview?.jar.progress_pct ?? 0;
  const unlocked = activeGoal?.status === "unlocked";
  const showProgress = Boolean(activeGoal) && progressPct > 0;

  const handleCheckinClick = () => {
    trackEvent("care_loop_hub_click_checkin", { entry: "post_purchase" });
  };

  const handleJarClick = () => {
    trackEvent("care_loop_hub_click_jar", { entry: "post_purchase" });
  };

  return (
    <section
      className={[
        "mx-3 mb-4 overflow-hidden rounded-2xl bg-gradient-to-br from-rose-50 via-amber-50 to-orange-50 p-4 shadow-sm ring-1 ring-rose-100",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="flex items-start gap-3">
        <span className="text-3xl" aria-hidden>
          {unlocked ? "🎁" : "💝"}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-rose-900">{hubTitle}</p>
          <p className="mt-1 text-sm leading-relaxed text-rose-800/90">{headline}</p>
          {purchaseCredit && purchaseCredit.credited_yuan > 0 && activeGoal && (
            <p className="mt-1 text-xs text-rose-700">
              本单攒入 {formatPriceYuan(purchaseCredit.credited_yuan)} · 进度{" "}
              {activeGoal.progress_pct.toFixed(0)}%
            </p>
          )}
          {subline && (
            <p className="mt-2 text-xs text-amber-900/75">{subline}</p>
          )}
          {(overview?.jar.pending_yuan ?? 0) > 0 && !activeGoal && (
            <p className="mt-2 text-xs text-amber-800/80">
              已有 {formatPriceYuan(overview!.jar.pending_yuan)} 心意暂存，设目标后自动并入
            </p>
          )}

          {showProgress && (
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-rose-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-rose-400 to-amber-400 transition-all duration-500"
                style={{ width: `${Math.min(100, progressPct)}%` }}
              />
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            {!activeGoal && orderSaved > 0 && (
              <Link
                to={pickLink}
                onClick={handleJarClick}
                className="inline-flex rounded-full bg-rose-500 px-4 py-2 text-sm font-medium text-white"
              >
                {goalCta}
              </Link>
            )}
            {activeGoal && (
              <Link
                to={unlocked ? "/care-jar" : "/care-jar"}
                onClick={handleJarClick}
                className="inline-flex rounded-full bg-rose-500 px-4 py-2 text-sm font-medium text-white"
              >
                {unlocked ? "去换购礼物" : jarCta}
              </Link>
            )}
            {user?.user_id && (
              <Link
                to="/cash-checkin"
                onClick={handleCheckinClick}
                className="inline-flex rounded-full bg-white px-4 py-2 text-sm font-medium text-rose-700 ring-1 ring-rose-200"
              >
                {overview?.checkin.checked_in_today ? "今日已签" : checkinCta}
              </Link>
            )}
          </div>
        </div>
      </div>
      <p className="mt-3 text-[10px] leading-snug text-rose-800/55">
        厚宁把日常采购里的省钱与签到心意，慢慢攒成送给家人的礼物。
      </p>
    </section>
  );
}
