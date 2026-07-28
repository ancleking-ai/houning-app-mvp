import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { LoadingState } from "../components/AsyncState";
import ProductImage from "../components/ProductImage";
import MpNavBar, { MpButton, MpPage } from "../components/mp";
import { useUser } from "../context/UserContext";
import type { CareLoopOverview, CareSavingsOverview } from "../types/api";
import { formatPriceYuan } from "../utils/price";
import { trackEvent } from "../utils/analytics";
import CareJarRedeemCelebration from "../components/care/CareJarRedeemCelebration";
import { notifyCareLoopUpdated } from "../utils/careLoopEvents";

export default function CareJarPage() {
  const navigate = useNavigate();
  const { user } = useUser();
  const userId = user?.user_id;

  const [overview, setOverview] = useState<CareSavingsOverview | null>(null);
  const [loopOverview, setLoopOverview] = useState<CareLoopOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [redeeming, setRedeeming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [showRedeemCelebration, setShowRedeemCelebration] = useState(false);
  const [redeemedBeneficiary, setRedeemedBeneficiary] = useState<string | null>(null);
  const [redeemedProductName, setRedeemedProductName] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api.getCareSavingsOverview(userId);
      setOverview(data);
      const loop = await api.getCareLoopOverview(userId).catch(() => null);
      setLoopOverview(loop);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRedeem = async () => {
    if (!userId || !overview?.active_goal || overview.active_goal.status !== "unlocked") {
      return;
    }
    setRedeeming(true);
    setActionMsg(null);
    try {
      const result = await api.redeemCareGoal(userId, overview.active_goal.goal_id);
      trackEvent("care_jar_redeem", { template_id: result.goal.template_id });
      setRedeemedBeneficiary(overview.active_goal.beneficiary_label);
      setRedeemedProductName(overview.active_goal.product.product_name);
      setShowRedeemCelebration(true);
      setActionMsg(null);
      notifyCareLoopUpdated();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "换购失败");
    } finally {
      setRedeeming(false);
    }
  };

  const handleCancel = async () => {
    if (!userId || !overview?.active_goal) {
      return;
    }
    if (!window.confirm("确定取消当前心意目标吗？已攒进度将保留在记录中。")) {
      return;
    }
    setCancelling(true);
    setActionMsg(null);
    try {
      await api.cancelCareGoal(userId, overview.active_goal.goal_id);
      await load();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "取消失败");
    } finally {
      setCancelling(false);
    }
  };

  const handleCloseCelebration = () => {
    setShowRedeemCelebration(false);
    void load();
  };

  const celebrationOverlay = (
    <CareJarRedeemCelebration
      visible={showRedeemCelebration}
      beneficiaryLabel={redeemedBeneficiary ?? "家人"}
      productName={redeemedProductName ?? undefined}
      onClose={handleCloseCelebration}
    />
  );

  if (!userId) {
    return (
      <MpPage>
        <MpNavBar title="家庭 · 心意罐" />
        <p className="p-4 text-sm text-gray-500">请先登录</p>
      </MpPage>
    );
  }

  if (loading) {
    return (
      <MpPage>
        <MpNavBar title="家庭 · 心意罐" />
        <LoadingState text="加载心意罐..." />
      </MpPage>
    );
  }

  if (error) {
    return (
      <MpPage>
        <MpNavBar title="家庭 · 心意罐" />
        <p className="p-4 text-sm text-red-600">{error}</p>
        <div className="mx-4">
          <MpButton onClick={() => void load()}>重试</MpButton>
        </div>
      </MpPage>
    );
  }

  const goal = overview?.active_goal;

  if (!goal) {
    return (
      <MpPage>
        <MpNavBar title="家庭 · 心意罐" />
        <div className="px-4 pb-8 pt-2">
          <div className="rounded-2xl bg-gradient-to-br from-rose-50 to-amber-50 p-6 text-center ring-1 ring-rose-100">
            <p className="text-5xl" aria-hidden>
              🏺
            </p>
            <h2 className="mt-3 text-lg font-semibold text-rose-900">把日常省钱攒成礼物</h2>
            <p className="mt-2 text-sm text-rose-800/80">
              每次在超市购物省下的钱，自动攒进罐子，攒满即可换购送给家人的好礼
            </p>
            <Link
              to="/care-jar/pick"
              className="mt-5 inline-flex rounded-full bg-rose-500 px-6 py-3 text-sm font-medium text-white"
            >
              选个礼物目标
            </Link>
          </div>
          {overview?.ledger.length ? (
            <section className="mt-6">
              <h3 className="mb-2 text-sm font-medium text-gray-700">最近攒入</h3>
              <ul className="space-y-2">
                {overview.ledger.map((entry) => (
                  <li
                    key={entry.entry_id}
                    className="rounded-xl bg-white px-3 py-2 text-sm text-gray-700 shadow-sm"
                  >
                    {entry.headline}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
        {celebrationOverlay}
      </MpPage>
    );
  }

  const unlocked = goal.status === "unlocked";
  const productForImage = {
    product_id: goal.product.product_id,
    product_name: goal.product.product_name,
    price: goal.product.price,
    list_price: goal.product.list_price,
    image_url: goal.product.image_url,
    category: "",
    shelf_zone: goal.product.shelf_zone,
    unit: "",
    is_on_sale: 0,
  };

  return (
    <MpPage>
      <MpNavBar title="家庭 · 心意罐" />
      <div className="px-4 pb-8 pt-2">
        <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-rose-50 to-amber-50 ring-1 ring-rose-100">
          <div className="p-4">
            <p className="text-xs text-rose-700">送给 {goal.beneficiary_label}</p>
            <h2 className="mt-1 text-lg font-semibold text-rose-900">{goal.title}</h2>
            <p className="mt-1 text-sm text-rose-800/80">{goal.subtitle}</p>
          </div>
          <div className="mx-4 overflow-hidden rounded-xl bg-white/80">
            <ProductImage product={productForImage} className="aspect-[4/3] w-full" />
          </div>
          <div className="p-4">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-2xl font-bold text-rose-900">
                  {formatPriceYuan(goal.progress_yuan)}
                </p>
                <p className="text-xs text-rose-700">
                  目标 {formatPriceYuan(goal.target_yuan)} · {goal.product.product_name}
                </p>
              </div>
              <p className="text-lg font-semibold text-amber-600">
                {goal.progress_pct.toFixed(0)}%
              </p>
            </div>
            <div className="mt-3 h-3 overflow-hidden rounded-full bg-rose-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-rose-400 to-amber-400 transition-all"
                style={{ width: `${Math.min(100, goal.progress_pct)}%` }}
              />
            </div>
            {unlocked ? (
              <div className="mt-4 rounded-xl bg-white/90 p-3 text-sm text-rose-900">
                <p className="font-medium">心意已满，可以带回家了</p>
                {goal.coupon_code && (
                  <p className="mt-1 text-xs text-rose-700">专属券码：{goal.coupon_code}</p>
                )}
              </div>
            ) : (
              <p className="mt-3 text-xs text-rose-700/80">
                继续日常购物，省钱会自动攒入 · {goal.compliance_note}
              </p>
            )}
          </div>
        </div>

        {loopOverview?.badges &&
          (loopOverview.badges.latest_unlock ||
            loopOverview.badges.streak_days_until_streak_7 > 0) && (
            <div className="mt-3 rounded-xl bg-white px-3 py-3 shadow-sm ring-1 ring-rose-100">
              {loopOverview.badges.latest_unlock && (
                <p className="text-sm font-medium text-rose-900">
                  🏅 {loopOverview.badges.latest_unlock.badge_label}
                </p>
              )}
              {loopOverview.badges.streak_days_until_streak_7 > 0 && (
                <p className="mt-1 text-xs text-rose-700/85">
                  再签 {loopOverview.badges.streak_days_until_streak_7} 天，解锁「坚持顾家」
                </p>
              )}
            </div>
          )}

        {actionMsg && (
          <p className="mt-3 rounded-lg bg-white px-3 py-2 text-sm text-gray-700 shadow-sm">
            {actionMsg}
          </p>
        )}

        <div className="mt-4 flex flex-col gap-2">
          {unlocked ? (
            <>
              <MpButton disabled={redeeming} onClick={() => void handleRedeem()}>
                {redeeming ? "处理中…" : "加入到店清单换购"}
              </MpButton>
              <MpButton variant="default" onClick={() => navigate("/store-plan")}>
                去到店清单
              </MpButton>
            </>
          ) : (
            <MpButton variant="default" disabled={cancelling} onClick={() => void handleCancel()}>
              {cancelling ? "处理中…" : "换一个目标"}
            </MpButton>
          )}
        </div>

        {overview?.ledger.length ? (
          <section className="mt-6">
            <h3 className="mb-2 text-sm font-medium text-gray-700">攒入记录</h3>
            <ul className="space-y-2">
              {overview.ledger.map((entry) => (
                <li
                  key={entry.entry_id}
                  className="rounded-xl bg-white px-3 py-2 text-sm text-gray-700 shadow-sm"
                >
                  {entry.headline}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
      {celebrationOverlay}
    </MpPage>
  );
}
