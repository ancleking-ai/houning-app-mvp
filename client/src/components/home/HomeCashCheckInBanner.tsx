import { Link } from "react-router-dom";
import { useCallback, useEffect, useState } from "react";
import { api } from "../../api/client";
import { useUser } from "../../context/UserContext";
import { useCareLoopRefreshListener } from "../../hooks/useCareLoopRefreshListener";
import CoinSprite from "../checkin/CoinSprite";
import RollingCashAmount from "../checkin/RollingCashAmount";
import { formatPriceYuan } from "../../utils/price";

const BANNER_COINS = [
  { left: "62%", top: "-8px", size: 22, delay: "0s", duration: "3.6s" },
  { left: "78%", top: "55%", size: 16, delay: "0.7s", duration: "4.2s" },
  { left: "88%", top: "8%", size: 14, delay: "1.3s", duration: "3.4s" },
  { left: "52%", top: "72%", size: 12, delay: "0.4s", duration: "4.8s" },
];

export default function HomeCashCheckInBanner() {
  const { user } = useUser();
  const [balance, setBalance] = useState<number | null>(null);
  const [checkedIn, setCheckedIn] = useState(false);
  const [careLoop, setCareLoop] = useState<
    import("../../types/api").CashRewardCareLoopView | undefined
  >(undefined);

  const load = useCallback(() => {
    if (!user?.user_id) {
      return;
    }
    void api
      .getCashRewardStatus(user.user_id)
      .then((status) => {
        setBalance(status.wallet.balance_yuan);
        setCheckedIn(status.wallet.checked_in_today);
        setCareLoop(status.care_loop);
      })
      .catch(() => {});
  }, [user?.user_id]);

  useEffect(() => {
    load();
  }, [load]);

  useCareLoopRefreshListener(load);

  const useCareLoop = Boolean(careLoop?.enabled && careLoop.ui_skin === "care_loop");
  const jarDisplay =
    (careLoop?.jar_progress_yuan ?? 0) > 0
      ? careLoop!.jar_progress_yuan
      : careLoop?.pending_yuan ?? 0;

  return (
    <Link
      to="/cash-checkin"
      className={[
        "home-cash-banner mx-3 mb-2 block overflow-hidden rounded-xl shadow-md",
        checkedIn ? "home-cash-banner--done" : "home-cash-banner--pulse",
      ].join(" ")}
    >
      <div className="home-cash-banner-shine" aria-hidden />
      <div className="home-cash-banner-ambience" aria-hidden>
        {BANNER_COINS.map((coin, index) => (
          <div
            key={index}
            className="home-cash-banner-coin"
            style={{
              left: coin.left,
              top: coin.top,
              animationDelay: coin.delay,
              animationDuration: coin.duration,
            }}
          >
            <CoinSprite size={coin.size} />
          </div>
        ))}
      </div>

      <div className="relative z-10 flex items-center justify-between px-4 py-3 text-white">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="text-sm font-bold">{useCareLoop ? "每日心意" : "签到领现金"}</p>
            {!checkedIn && (
              <span className="home-cash-banner-cta">{useCareLoop ? "去签到" : "去签到"}</span>
            )}
          </div>
          <p className="mt-0.5 text-[11px] opacity-90">
            {useCareLoop
              ? checkedIn
                ? careLoop?.jar_headline ?? "今日心意已签"
                : "今日心意待签 · 为家人添心意"
              : checkedIn
                ? "今日已签 · 做任务加速提现"
                : "点我签到 · 红包涨不停"}
          </p>
        </div>
        <div className="shrink-0 text-right pl-2">
          {useCareLoop && jarDisplay > 0 ? (
            <div>
              <p className="text-[10px] opacity-80">心意罐</p>
              <RollingCashAmount value={jarDisplay} size="compact" />
            </div>
          ) : balance != null ? (
            <RollingCashAmount value={balance} size="compact" />
          ) : (
            <span className="text-lg font-bold">¥--</span>
          )}
          {useCareLoop && balance != null && (
            <p className="mt-0.5 text-[10px] opacity-75">券 {formatPriceYuan(balance)}</p>
          )}
        </div>
      </div>
    </Link>
  );
}
