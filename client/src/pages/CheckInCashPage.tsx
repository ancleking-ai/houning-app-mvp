import { useCallback, useEffect, useMemo, useState } from "react";

import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { api } from "../api/client";

import { LoadingState } from "../components/AsyncState";

import CheckInCalendar from "../components/checkin/CheckInCalendar";

import CheckInCelebration from "../components/checkin/CheckInCelebration";

import CheckInHeroAmbience from "../components/checkin/CheckInHeroAmbience";

import RollingCashAmount from "../components/checkin/RollingCashAmount";

import ShareBoostPanel from "../components/checkin/ShareBoostPanel";

import MpNavBar, { MpButton, MpPage } from "../components/mp";

import { useUser } from "../context/UserContext";

import type { CashRewardStatus } from "../types/api";

import { trackEvent } from "../utils/analytics";
import { notifyCareLoopUpdated } from "../utils/careLoopEvents";

import {

  playCheckInSuccess,

  playCoinRain,

  playTaskClaim,

  playWithdrawSuccess,

} from "../utils/checkInSounds";

import { formatPriceYuan } from "../utils/price";



export default function CheckInCashPage() {

  const navigate = useNavigate();

  const [searchParams, setSearchParams] = useSearchParams();

  const { user } = useUser();

  const userId = user?.user_id;

  const shareRef = searchParams.get("ref");



  const [status, setStatus] = useState<CashRewardStatus | null>(null);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState<string | null>(null);

  const [checkingIn, setCheckingIn] = useState(false);

  const [withdrawing, setWithdrawing] = useState(false);

  const [claimingTaskId, setClaimingTaskId] = useState<string | null>(null);

  const [helping, setHelping] = useState(false);

  const [helpMsg, setHelpMsg] = useState<string | null>(null);

  const [displayBalance, setDisplayBalance] = useState(0);

  const [displayJarAmount, setDisplayJarAmount] = useState(0);

  const [animating, setAnimating] = useState(false);

  const [celebrate, setCelebrate] = useState(false);

  const [rewardPop, setRewardPop] = useState<string | null>(null);

  const [withdrawMsg, setWithdrawMsg] = useState<string | null>(null);

  const [celebrateVariant, setCelebrateVariant] = useState<"checkin" | "withdraw">("checkin");

  const [lastCareHeadline, setLastCareHeadline] = useState<string | null>(null);
  const [badgeToast, setBadgeToast] = useState<string | null>(null);



  const careLoop = status?.care_loop;

  const useCareLoopSkin = Boolean(careLoop?.enabled && careLoop.ui_skin === "care_loop");

  const pageTitle = useCareLoopSkin

    ? careLoop?.checkin_page_title ?? "每日心意"

    : "签到领现金";



  const syncDisplayAmounts = useCallback((data: CashRewardStatus) => {

    setDisplayBalance(data.wallet.balance_yuan);

    if (data.care_loop?.enabled && data.care_loop.ui_skin === "care_loop") {

      const jarAmount =

        data.care_loop.jar_progress_yuan > 0

          ? data.care_loop.jar_progress_yuan

          : data.care_loop.pending_yuan;

      setDisplayJarAmount(jarAmount);

    } else {

      setDisplayJarAmount(0);

    }

  }, []);



  const load = useCallback(async () => {

    if (!userId) {

      return;

    }

    setLoading(true);

    setError(null);

    try {

      const data = await api.getCashRewardStatus(userId);

      setStatus(data);

      syncDisplayAmounts(data);

    } catch (err) {

      setError(err instanceof Error ? err.message : "加载失败");

    } finally {

      setLoading(false);

    }

  }, [userId, syncDisplayAmounts]);



  useEffect(() => {

    void load();

  }, [load]);



  const progressPct = useMemo(() => {

    if (useCareLoopSkin && careLoop && careLoop.jar_target_yuan > 0) {

      return Math.min(100, careLoop.progress_pct);

    }

    if (!status) {

      return 0;

    }

    return Math.min(100, (status.wallet.balance_yuan / status.wallet.withdraw_threshold) * 100);

  }, [useCareLoopSkin, careLoop, status]);



  const handleCheckin = async () => {

    if (!userId || !status || status.wallet.checked_in_today) {

      return;

    }

    setCheckingIn(true);

    setError(null);

    try {

      const result = await api.cashRewardCheckin(userId);

      trackEvent("cash_checkin", {

        reward_yuan: result.reward_yuan,

        streak_day: result.streak_day,

        ui_skin: careLoop?.ui_skin ?? "classic_cash",

        jar_credited_yuan: result.jar_credited_yuan ?? 0,

      });

      if ((result.jar_credited_yuan ?? 0) > 0) {

        trackEvent("care_checkin_jar_credit", {

          jar_yuan: result.jar_credited_yuan,

          wallet_yuan: result.wallet_credited_yuan ?? 0,

          streak_day: result.streak_day,

        });

      }

      playCheckInSuccess();

      playCoinRain();

      setCelebrateVariant("checkin");

      setCelebrate(true);

      setAnimating(true);

      setRewardPop(result.care_headline ?? "红包已到账");

      setLastCareHeadline(result.care_headline ?? null);

      if (result.badge_unlocked) {
        setBadgeToast(
          `你获得了「${result.badge_unlocked.badge_label}」，厚宁记住了你的坚持`
        );
        trackEvent("care_badge_unlock", { badge_type: result.badge_unlocked.badge_type });
      }

      const refreshed = await api.getCashRewardStatus(userId);

      setStatus(refreshed);

      syncDisplayAmounts(refreshed);

      notifyCareLoopUpdated();

      window.setTimeout(() => {

        setCelebrate(false);

        setAnimating(false);

        setRewardPop(null);

        setBadgeToast(null);

      }, 1600);

    } catch (err) {

      setError(err instanceof Error ? err.message : "签到失败");

    } finally {

      setCheckingIn(false);

    }

  };



  const handleClaimTask = async (taskId: string) => {

    if (!userId) {

      return;

    }

    setClaimingTaskId(taskId);

    setError(null);

    try {

      const result = await api.claimCashRewardTask(userId, taskId);

      trackEvent("cash_task_claim", {

        task_id: taskId,

        reward_yuan: result.reward_yuan,

        jar_credited_yuan: result.jar_credited_yuan ?? 0,

        ui_skin: careLoop?.ui_skin ?? "classic_cash",

      });

      if ((result.jar_credited_yuan ?? 0) > 0) {

        trackEvent("care_checkin_jar_credit", {

          jar_yuan: result.jar_credited_yuan,

          wallet_yuan: result.wallet_credited_yuan ?? 0,

          streak_day: status?.wallet.streak_days ?? 0,

        });

      }

      playTaskClaim();

      setAnimating(true);

      setRewardPop(result.care_headline ?? "红包已到账");

      setLastCareHeadline(result.care_headline ?? null);

      setDisplayBalance(result.balance_after);

      await load();

      notifyCareLoopUpdated();

      window.setTimeout(() => {

        setAnimating(false);

        setRewardPop(null);

      }, 900);

    } catch (err) {

      setError(err instanceof Error ? err.message : "领取失败");

    } finally {

      setClaimingTaskId(null);

    }

  };



  const handleWithdraw = async () => {

    if (!userId || !status?.wallet.can_withdraw) {

      return;

    }

    setWithdrawing(true);

    setError(null);

    try {

      const result = await api.withdrawCashReward(userId);

      trackEvent("cash_withdraw", { withdrawn_yuan: result.withdrawn_yuan });

      playWithdrawSuccess();

      setCelebrateVariant("withdraw");

      setCelebrate(true);

      setWithdrawMsg(

        `已兑换 ${result.coupon.title}：满${result.coupon.min_spend_yuan}减${result.coupon.discount_yuan}，券码 ${result.coupon.code}`

      );

      setDisplayBalance(result.wallet.balance_yuan);

      setAnimating(true);

      await load();

      window.setTimeout(() => setCelebrate(false), 1500);

    } catch (err) {

      setError(err instanceof Error ? err.message : "兑换失败");

    } finally {

      setWithdrawing(false);

    }

  };



  const handleShareHelp = async () => {

    if (!userId || !shareRef || shareRef === status?.share.share_ref) {

      return;

    }

    setHelping(true);

    setError(null);

    setHelpMsg(null);

    try {

      const result = await api.shareHelpCashReward(userId, shareRef);

      trackEvent("cash_share_help", {

        beneficiary_user_id: result.beneficiary_user_id,

        boost_yuan: result.boost_yuan,

      });

      playTaskClaim();

      setHelpMsg("助力成功！好友红包已到账");

      searchParams.delete("ref");

      setSearchParams(searchParams, { replace: true });

    } catch (err) {

      setError(err instanceof Error ? err.message : "助力失败");

    } finally {

      setHelping(false);

    }

  };



  const showHelpBanner =

    Boolean(shareRef) && Boolean(status) && shareRef !== status?.share.share_ref;



  if (!userId) {

    return (

      <MpPage>

        <MpNavBar title={pageTitle} showBack />

        <p className="px-4 py-8 text-center text-wx-sm text-wx-secondary">用户未初始化</p>

      </MpPage>

    );

  }



  if (loading || !status) {

    return (

      <MpPage>

        <MpNavBar title={pageTitle} showBack />

        <LoadingState text={useCareLoopSkin ? "加载每日心意..." : "加载红包..."} />

      </MpPage>

    );

  }



  const walletActionLabel = careLoop?.wallet_action_label ?? "兑换超市券";

  const heroJarHeadline = careLoop?.jar_headline ?? null;



  return (

    <MpPage>

      <div className="cash-checkin-page relative">

        <div className="[&_.mp-navbar]:bg-transparent [&_.mp-navbar]:text-white [&_.mp-navbar-back]:text-white">

          <MpNavBar title={pageTitle} showBack />

        </div>

        <CheckInCelebration active={celebrate} variant={celebrateVariant} />



        <div className="relative px-4 pb-4 pt-2 text-center text-white">

          <CheckInHeroAmbience />

          {useCareLoopSkin ? (

            <>

              <p className="relative text-sm opacity-90">心意罐 · 为家人攒礼物</p>

              <div className="relative mt-3">

                {rewardPop && (

                  <span className="cash-reward-pop">

                    {rewardPop}

                    <span className="cash-reward-pop-coin" aria-hidden>

                      💝

                    </span>

                  </span>

                )}

                <RollingCashAmount value={displayJarAmount} animating={animating} />

              </div>

              <p className="mt-2 text-xs opacity-85">{heroJarHeadline}</p>

              <p className="mt-2 text-[11px] opacity-75">

                {walletActionLabel}钱包 {formatPriceYuan(status.wallet.balance_yuan)}

                {status.wallet.can_withdraw

                  ? " · 已达标"

                  : ` · 还差 ${formatPriceYuan(status.wallet.remaining_to_withdraw)}`}

              </p>

            </>

          ) : (

            <>

              <p className="relative text-sm opacity-90">我的现金红包（满额兑券）</p>

              <div className="relative mt-3">

                {rewardPop && (

                  <span className="cash-reward-pop">

                    {rewardPop}

                    <span className="cash-reward-pop-coin" aria-hidden>

                      💰

                    </span>

                  </span>

                )}

                <RollingCashAmount value={displayBalance} animating={animating} />

              </div>

              <p className="mt-2 text-xs opacity-80">

                满 ¥{status.wallet.withdraw_threshold.toFixed(0)} 可兑换超市券

                {status.wallet.can_withdraw

                  ? " · 已达标！"

                  : ` · 还差 ¥${status.wallet.remaining_to_withdraw.toFixed(2)}`}

              </p>

            </>

          )}



          <div className="mx-6 mt-4">

            <div className="cash-progress-track">

              <div className="cash-progress-fill" style={{ width: `${progressPct}%` }} />

            </div>

          </div>



          <p className="mt-3 text-xs opacity-75">

            {useCareLoopSkin

              ? status.wallet.streak_days > 0

                ? `已连续陪伴 ${status.wallet.streak_days} 天`

                : "每日签到，7 天加倍进罐"

              : status.wallet.withdraw_count > 0

                ? `已兑换 ${status.wallet.withdraw_count} 次超市券`

                : "连续签到，第7天奖励最高"}

          </p>

          {lastCareHeadline && useCareLoopSkin && (

            <p className="mt-2 text-[11px] opacity-80">{lastCareHeadline}</p>

          )}

        </div>



        {badgeToast && (
          <div className="mx-4 mt-3 rounded-xl bg-amber-50 px-3 py-2 text-center text-sm text-amber-950 ring-1 ring-amber-100">
            {badgeToast}
          </div>
        )}

        <div className="mx-4 mt-2">

          <CheckInCalendar

            days={status.checkin_calendar}

            headline={status.checkin_calendar_headline}

            celebrateDay={celebrate && celebrateVariant === "checkin"}

            uiSkin={useCareLoopSkin ? "care_loop" : "classic_cash"}

          />

        </div>



        <div className="relative mx-4 mt-2">

          <button

            type="button"

            className="cash-checkin-btn"

            disabled={checkingIn || status.wallet.checked_in_today}

            onClick={() => void handleCheckin()}

          >

            <span className="cash-checkin-btn-shine" aria-hidden />

            {status.wallet.checked_in_today

              ? useCareLoopSkin

                ? "今日心意已签 · 明天再来"

                : "今日已签到 · 明天再来"

              : checkingIn

                ? "签到中…"

                : useCareLoopSkin

                  ? "立即签到 · 添一份心意"

                  : "立即签到领随机红包"}

          </button>

        </div>



        {!useCareLoopSkin && status.wallet.can_withdraw && (

          <div className="mx-4 mt-3">

            <MpButton block disabled={withdrawing} onClick={() => void handleWithdraw()}>

              {withdrawing ? "兑换中…" : `立即兑换 ¥${status.coupon_preview.discount_yuan} 超市券`}

            </MpButton>

          </div>

        )}



        {useCareLoopSkin && status.wallet.can_withdraw && (

          <div className="mx-4 mt-3">

            <MpButton block disabled={withdrawing} onClick={() => void handleWithdraw()}>

              {withdrawing ? "兑换中…" : `${walletActionLabel} · ¥${status.coupon_preview.discount_yuan}`}

            </MpButton>

          </div>

        )}



        {useCareLoopSkin && !careLoop?.beneficiary_label && (careLoop?.pending_yuan ?? 0) <= 0 && (

          <div className="mx-4 mt-3 rounded-xl bg-white/90 px-3 py-2 text-center text-xs text-rose-800">

            还没有心意目标？

            <Link to="/care-jar/pick" className="ml-1 font-medium text-pdd-red">

              去选一个 →

            </Link>

          </div>

        )}



        {withdrawMsg && (

          <div className="mx-4 mt-3 rounded-xl bg-white/95 px-3 py-2 text-left text-xs text-green-800">

            {withdrawMsg}

            <Link to="/plaza/coupons" className="ml-2 text-pdd-red">

              查看我的券 →

            </Link>

          </div>

        )}



        {showHelpBanner && (

          <div className="cash-help-banner mx-4 mt-3">

            <div>

              <p className="text-sm font-bold text-wx-text">好友邀你助力</p>

              <p className="text-xs text-wx-secondary">

                点一下帮 TA 领随机红包，加速提现

              </p>

            </div>

            <button

              type="button"

              className="cash-help-btn"

              disabled={helping}

              onClick={() => void handleShareHelp()}

            >

              {helping ? "助力中…" : "立即助力"}

            </button>

          </div>

        )}



        {helpMsg && (

          <div className="mx-4 mt-3 rounded-xl bg-green-50 px-3 py-2 text-center text-xs text-green-800">

            {helpMsg}

          </div>

        )}



        <div className="mx-4 mt-4">

          <ShareBoostPanel

            share={status.share}

            onCopied={() => trackEvent("cash_share_copy", { share_ref: status.share.share_ref })}

          />

        </div>



        <div className="mx-4 mt-5 rounded-2xl bg-white/95 p-4 shadow-md">

          <h2 className="text-base font-bold text-wx-text">

            {useCareLoopSkin ? "做任务添心意" : "做任务领随机红包"}

          </h2>

          <p className="mt-1 text-xs text-wx-secondary">

            {useCareLoopSkin

              ? "完成任务后回来领取，大部分会进心意罐"

              : "完成任务后回来领取，金额随机惊喜"}

          </p>

          <ul className="mt-3 space-y-2">

            {status.tasks.map((task) => (

              <li key={task.task_id} className="cash-task-card">

                <div className="min-w-0 flex-1 text-left">

                  <p className="text-sm font-medium text-wx-text">{task.title}</p>

                  <p className="text-xs text-wx-secondary">{task.description}</p>

                </div>

                {task.claimed_today ? (

                  <span className="text-xs text-wx-secondary">已领</span>

                ) : task.eligible ? (

                  <button

                    type="button"

                    className="rounded-full bg-pdd-red px-3 py-1 text-xs text-white"

                    disabled={claimingTaskId === task.task_id}

                    onClick={() => void handleClaimTask(task.task_id)}

                  >

                    {claimingTaskId === task.task_id ? "…" : "领取"}

                  </button>

                ) : (

                  <button

                    type="button"

                    className="rounded-full border border-pdd-red px-3 py-1 text-xs text-pdd-red"

                    onClick={() => navigate(task.link_path)}

                  >

                    去完成

                  </button>

                )}

              </li>

            ))}

          </ul>

        </div>



        <p className="mx-6 mt-4 pb-6 text-center text-[10px] leading-relaxed text-wx-secondary">

          {status.disclaimer}

        </p>



        {error && (

          <p className="mx-4 mb-4 text-center text-sm text-red-600">{error}</p>

        )}

      </div>

    </MpPage>

  );

}

