import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, ApiError } from "../api/client";
import { ErrorState, LoadingState } from "../components/AsyncState";
import { MpPage } from "../components/mp";
import { useUser } from "../context/UserContext";
import type { MemberCoupon } from "../types/api";

function statusLabel(status: MemberCoupon["status"]): string {
  if (status === "active") return "可使用";
  if (status === "used") return "已核销";
  return "已过期";
}

function statusClass(status: MemberCoupon["status"]): string {
  if (status === "active") return "bg-pdd-pink text-pdd-red";
  if (status === "used") return "bg-gray-100 text-gray-500";
  return "bg-gray-100 text-gray-400";
}

export default function PlazaCouponsPage() {
  const navigate = useNavigate();
  const { user, loading: userLoading } = useUser();
  const [coupons, setCoupons] = useState<MemberCoupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getPlazaUserCoupons(user.user_id);
      setCoupons(data.coupons);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (userLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    void load();
  }, [load, user, userLoading]);

  return (
    <MpPage>
      <header className="flex items-center justify-between border-b border-gray-200 bg-white px-4 py-3">
        <button type="button" onClick={() => navigate(-1)} className="text-sm text-gray-600">
          返回
        </button>
        <h1 className="text-base font-semibold text-gray-900">我的券包</h1>
        <span className="w-8" />
      </header>

      <div className="border-b border-gray-100 bg-amber-50 px-4 py-3 text-xs text-amber-900">
        到店结账时出示券码，店员在店长台或收银台核销。
        {user?.pos_member_id ? (
          <span className="block mt-1 text-amber-800">
            已绑定会员卡，收银台核销后可同步 POS 积分
            {user.pos_member_points != null && `（当前 ${user.pos_member_points} 分）`}
          </span>
        ) : (
          <span className="block mt-1 text-amber-800/80">绑定会员卡后，收银台核销可自动累计 POS 积分。</span>
        )}
      </div>

      {!user && !userLoading && (
        <div className="px-4 py-16 text-center text-sm text-gray-500">请先进入 App 完成用户初始</div>
      )}

      {user && loading && <LoadingState text="加载券包..." />}
      {user && !loading && error && (
        <ErrorState message={error} onRetry={() => void load()} />
      )}

      {user && !loading && !error && coupons.length === 0 && (
        <div className="px-4 py-16 text-center">
          <p className="text-sm text-gray-500">暂无优惠</p>
          <p className="mt-1 text-xs text-gray-400">首次晒菜或登上榜单可获得</p>
        </div>
      )}

      {user && !loading && !error && coupons.length > 0 && (
        <ul className="space-y-3 p-4 pb-safe-nav">
          {coupons.map((coupon) => (
            <li
              key={coupon.coupon_id}
              className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-gray-900">{coupon.title}</p>
                  <p className="mt-1 text-sm text-pdd-red">
                    满 {coupon.min_spend_yuan} 元减 {coupon.discount_yuan} 元
                  </p>
                </div>
                <span
                  className={[
                    "shrink-0 rounded-full px-2 py-1 text-xs",
                    statusClass(coupon.status),
                  ].join(" ")}
                >
                  {statusLabel(coupon.status)}
                </span>
              </div>
              {coupon.status === "active" && (
                <div className="mt-3 rounded-lg bg-gray-50 px-3 py-2 text-center">
                  <p className="text-xs text-gray-500">券码</p>
                  <p className="mt-1 font-mono text-lg font-bold tracking-widest text-gray-900">
                    {coupon.code}
                  </p>
                </div>
              )}
              <p className="mt-2 text-xs text-gray-400">
                有效期至 {new Date(coupon.expires_at).toLocaleDateString()}
                {coupon.redeemed_at &&
                  ` · 已于 ${new Date(coupon.redeemed_at).toLocaleDateString()} 核销`}
              </p>
            </li>
          ))}
        </ul>
      )}
    </MpPage>
  );
}
