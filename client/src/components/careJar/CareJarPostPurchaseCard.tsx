import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { api } from "../../api/client";
import { useUser } from "../../context/UserContext";
import type { CareGoalTemplate, CareSavingsCreditResult } from "../../types/api";
import {
  careJarPostPurchaseCta,
  careJarPostPurchaseNudge,
} from "../../utils/careJarCopy";
import { formatPriceYuan } from "../../utils/price";

interface CareJarPostPurchaseCardProps {
  careSavings: CareSavingsCreditResult;
  sourceRef?: string | null;
  sourceType?: "delivery_order" | "pos_purchase" | null;
}

export default function CareJarPostPurchaseCard({
  careSavings,
  sourceRef,
  sourceType,
}: CareJarPostPurchaseCardProps) {
  const { user } = useUser();
  const { active_goal, credited_yuan, order_saved_yuan, headline } = careSavings;
  const [templates, setTemplates] = useState<CareGoalTemplate[]>([]);

  useEffect(() => {
    if (!user?.user_id || active_goal) {
      return;
    }
    void api
      .getCareSavingsOverview(user.user_id)
      .then((overview) => setTemplates(overview.templates))
      .catch(() => {});
  }, [user?.user_id, active_goal]);

  if (order_saved_yuan <= 0 && !active_goal) {
    return null;
  }

  const pickLink =
    sourceRef && sourceType
      ? `/care-jar/pick?source_type=${sourceType}&source_ref=${encodeURIComponent(sourceRef)}`
      : "/care-jar/pick";

  if (!active_goal && order_saved_yuan > 0) {
    return (
      <section className="mx-4 mb-4 overflow-hidden rounded-2xl bg-gradient-to-br from-rose-50 to-amber-50 p-4 shadow-sm ring-1 ring-rose-100">
        <div className="flex items-start gap-3">
          <span className="text-3xl" aria-hidden>
            🏺
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-rose-900">家庭 · 心意罐</p>
            <p className="mt-1 text-sm text-rose-800/90">
              {careJarPostPurchaseNudge(templates, order_saved_yuan)}
            </p>
            <Link
              to={pickLink}
              className="mt-3 inline-flex rounded-full bg-rose-500 px-4 py-2 text-sm font-medium text-white"
            >
              {careJarPostPurchaseCta(templates)}
            </Link>
          </div>
        </div>
      </section>
    );
  }

  if (!active_goal) {
    return null;
  }

  const unlocked = active_goal.status === "unlocked";

  return (
    <section className="mx-4 mb-4 overflow-hidden rounded-2xl bg-gradient-to-br from-rose-50 to-amber-50 p-4 shadow-sm ring-1 ring-rose-100">
      <div className="flex items-start gap-3">
        <span className="text-3xl" aria-hidden>
          {unlocked ? "🎁" : "🏺"}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-rose-900">{active_goal.title}</p>
          <p className="mt-1 text-sm text-rose-800/90">{headline}</p>
          {credited_yuan > 0 && (
            <p className="mt-1 text-xs text-rose-700">
              本单攒入 {formatPriceYuan(credited_yuan)} · 进度 {active_goal.progress_pct.toFixed(0)}%
            </p>
          )}
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-rose-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-rose-400 to-amber-400 transition-all duration-500"
              style={{ width: `${Math.min(100, active_goal.progress_pct)}%` }}
            />
          </div>
          <Link
            to="/care-jar"
            className="mt-3 inline-flex rounded-full bg-rose-500 px-4 py-2 text-sm font-medium text-white"
          >
            {unlocked ? "去换购礼物" : "查看心意罐"}
          </Link>
        </div>
      </div>
    </section>
  );
}
