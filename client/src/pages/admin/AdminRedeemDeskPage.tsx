import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AdminApiError, adminApi } from "../../api/admin";
import type { AdminRedeemLookup, AdminRedeemRecentItem } from "../../types/api";

const KIND_LABEL = {
  coupon: "优惠券",
  complaint: "客诉换货码",
} as const;

const COUPON_STATUS_LABEL = {
  active: "有效",
  used: "已核销",
  expired: "已过期",
} as const;

function formatTime(value: string): string {
  return new Date(value).toLocaleString();
}

export default function AdminRedeemDeskPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCode = searchParams.get("code") ?? "";
  const inputRef = useRef<HTMLInputElement>(null);

  const [codeInput, setCodeInput] = useState(initialCode);
  const [lookup, setLookup] = useState<AdminRedeemLookup | null>(null);
  const [note, setNote] = useState("");
  const [recent, setRecent] = useState<AdminRedeemRecentItem[]>([]);
  const [lookingUp, setLookingUp] = useState(false);
  const [redeeming, setRedeeming] = useState(false);
  const [loadingRecent, setLoadingRecent] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadRecent = useCallback(async () => {
    setLoadingRecent(true);
    try {
      const data = await adminApi.getRecentRedemptions(30);
      setRecent(data.items);
    } catch {
      // non-blocking
    } finally {
      setLoadingRecent(false);
    }
  }, []);

  useEffect(() => {
    void loadRecent();
  }, [loadRecent]);

  useEffect(() => {
    if (!initialCode) {
      inputRef.current?.focus();
      return;
    }
    setCodeInput(initialCode.toUpperCase());
    void (async () => {
      setLookingUp(true);
      setError(null);
      setLookup(null);
      try {
        const data = await adminApi.lookupRedeemCode(initialCode);
        setLookup(data.lookup);
      } catch (err) {
        setError(err instanceof AdminApiError ? err.message : "查码失败");
      } finally {
        setLookingUp(false);
      }
    })();
  }, [initialCode]);

  useEffect(() => {
    const code = codeInput.trim();
    if (code) {
      setSearchParams({ code }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  }, [codeInput, setSearchParams]);

  const handleLookup = async (raw?: string) => {
    const code = (raw ?? codeInput).trim();
    if (!code) {
      setError("请输入券码或换货码");
      return;
    }
    setCodeInput(code.toUpperCase());
    setLookingUp(true);
    setError(null);
    setMessage(null);
    setLookup(null);
    try {
      const data = await adminApi.lookupRedeemCode(code);
      setLookup(data.lookup);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "查码失败");
    } finally {
      setLookingUp(false);
    }
  };

  const handleRedeem = async () => {
    if (!lookup?.redeemable) return;
    const code = lookup.code;
    setRedeeming(true);
    setError(null);
    setMessage(null);
    try {
      if (lookup.type === "coupon") {
        const result = await adminApi.redeemCoupon(code);
        setMessage(
          `已核销优惠券 ${result.coupon.code} · ${result.coupon.title}${
            result.redemption.points_awarded > 0
              ? ` · +${result.redemption.points_awarded} 积分`
              : ""
          }`
        );
      } else {
        await adminApi.redeemComplaintCode(code, note.trim() || undefined);
        setMessage(`已核销换货码 ${code} · ${lookup.product_name}`);
      }
      setLookup(null);
      setCodeInput("");
      setNote("");
      await loadRecent();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "核销失败");
    } finally {
      setRedeeming(false);
    }
  };

  const reset = () => {
    setCodeInput("");
    setLookup(null);
    setNote("");
    setError(null);
    setMessage(null);
    inputRef.current?.focus();
  };

  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-gradient-to-br from-gray-900 to-gray-800 p-5 text-white shadow-sm">
        <h2 className="text-xl font-semibold">核销台</h2>
        <p className="mt-1 text-sm text-gray-300">
          会员到店出示码，输入后查询 → 确认核销。支持优惠券（HN…）与客诉换货码（HH…）。
        </p>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
        <label className="block text-sm font-medium text-gray-900">输入码</label>
        <div className="mt-2 flex flex-wrap gap-2">
          <input
            ref={inputRef}
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key === "Enter") void handleLookup();
            }}
            placeholder="HNxxxxxxxx 或 HHxxxxxx"
            className="min-w-[200px] flex-1 rounded-xl border border-gray-300 px-4 py-3 font-mono text-lg uppercase tracking-wide"
            autoComplete="off"
          />
          <button
            type="button"
            disabled={lookingUp || !codeInput.trim()}
            onClick={() => void handleLookup()}
            className="rounded-xl bg-gray-100 px-5 py-3 text-sm font-medium text-gray-800 disabled:opacity-50"
          >
            {lookingUp ? "查询中…" : "查询"}
          </button>
        </div>
      </section>

      {error && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}
      {message && (
        <div className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</div>
      )}

      {lookup && (
        <section className="rounded-2xl border-2 border-emerald-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span
                className={[
                  "inline-block rounded-full px-2.5 py-0.5 text-xs font-medium",
                  lookup.type === "coupon"
                    ? "bg-blue-100 text-blue-800"
                    : "bg-amber-100 text-amber-800",
                ].join(" ")}
              >
                {KIND_LABEL[lookup.type]}
              </span>
              <p className="mt-2 font-mono text-2xl font-semibold tracking-wide text-gray-900">
                {lookup.code}
              </p>
            </div>
            <span
              className={[
                "rounded-full px-3 py-1 text-sm font-medium",
                lookup.redeemable
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-gray-100 text-gray-600",
              ].join(" ")}
            >
              {lookup.status_message}
            </span>
          </div>

          {lookup.type === "coupon" ? (
            <div className="mt-4 space-y-2 text-sm text-gray-700">
              <p className="text-lg font-medium text-gray-900">{lookup.coupon.title}</p>
              <p>
                满 {lookup.coupon.min_spend_yuan} 元减 {lookup.coupon.discount_yuan} 元 ·{" "}
                {COUPON_STATUS_LABEL[lookup.coupon.status]}
              </p>
              <p>
                会员：
                <Link
                  to={`/admin/members/${lookup.coupon.user_id}`}
                  className="ml-1 text-emerald-600 underline"
                >
                  {lookup.coupon.member_display_name}
                </Link>
                {lookup.coupon.member_phone && (
                  <span className="ml-2 text-gray-500">{lookup.coupon.member_phone}</span>
                )}
              </p>
              {lookup.coupon.expires_at && (
                <p className="text-gray-500">
                  有效期至 {formatTime(lookup.coupon.expires_at)}
                </p>
              )}
            </div>
          ) : (
            <div className="mt-4 space-y-2 text-sm text-gray-700">
              <p>
                <span className="text-gray-500">换货商品：</span>
                <strong>{lookup.product_name}</strong>
              </p>
              <p>
                <span className="text-gray-500">会员：</span>
                {lookup.member_name ?? "—"}
              </p>
              <p>
                <span className="text-gray-500">关联工单：</span>
                <Link
                  to="/admin/complaints"
                  className="font-mono text-emerald-600 underline"
                >
                  {lookup.ticket_id}
                </Link>
              </p>
              {lookup.redeemable && (
                <label className="mt-2 block">
                  <span className="text-xs text-gray-500">备注（可选）</span>
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="如：已当面换货"
                    className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                  />
                </label>
              )}
            </div>
          )}

          <div className="mt-5 flex flex-wrap gap-2">
            {lookup.redeemable ? (
              <button
                type="button"
                disabled={redeeming}
                onClick={() => void handleRedeem()}
                className="rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white disabled:opacity-50"
              >
                {redeeming ? "核销中…" : "确认核销"}
              </button>
            ) : (
              <p className="text-sm text-gray-500">该码当前不可核销</p>
            )}
            <button
              type="button"
              onClick={reset}
              className="rounded-xl border border-gray-300 px-4 py-3 text-sm text-gray-600"
            >
              扫下一码
            </button>
          </div>
        </section>
      )}

      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold text-gray-900">最近核销</h3>
          <Link to="/admin/audit?action=coupon.redeem" className="text-xs text-emerald-600 underline">
            查看审计
          </Link>
        </div>
        {loadingRecent ? (
          <p className="mt-3 text-sm text-gray-500">加载中…</p>
        ) : recent.length === 0 ? (
          <p className="mt-3 text-sm text-gray-500">暂无核销记录</p>
        ) : (
          <ul className="mt-3 divide-y divide-gray-100">
            {recent.map((item) => (
              <li key={`${item.kind}-${item.redemption_id}`} className="flex flex-wrap gap-x-3 py-2.5 text-sm">
                <span
                  className={[
                    "rounded px-1.5 py-0.5 text-xs font-medium",
                    item.kind === "coupon"
                      ? "bg-blue-50 text-blue-700"
                      : "bg-amber-50 text-amber-700",
                  ].join(" ")}
                >
                  {item.kind === "coupon" ? "券" : "换货"}
                </span>
                <span className="font-mono font-medium text-gray-900">{item.code}</span>
                <span className="text-gray-600">{item.summary}</span>
                <span className="text-gray-400">{item.channel}</span>
                {item.points_awarded != null && item.points_awarded > 0 && (
                  <span className="text-emerald-700">+{item.points_awarded} 积分</span>
                )}
                <span className="ml-auto text-xs text-gray-400">{formatTime(item.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-xs text-gray-500">
        发券、作废券请去
        <Link to="/admin/coupons" className="mx-1 text-emerald-600 underline">
          优惠券管理
        </Link>
        ；审批换货码请去
        <Link to="/admin/complaints" className="mx-1 text-emerald-600 underline">
          客诉
        </Link>
        。
      </p>
    </div>
  );
}
