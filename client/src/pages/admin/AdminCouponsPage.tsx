import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AdminApiError, adminApi } from "../../api/admin";
import type { AdminCouponListItem, AdminCouponsListResult, MemberCoupon } from "../../types/api";

type StatusFilter = "all" | "active" | "used" | "expired";

const STATUS_LABEL: Record<MemberCoupon["status"], string> = {
  active: "有效",
  used: "已核销",
  expired: "已过期",
};

const CAMPAIGN_LABEL: Record<string, string> = {
  family_profile_complete: "家庭档案",
  first_post: "首晒",
  admin_manual: "店长手工",
};

function formatTime(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString();
}

function campaignLabel(type: string): string {
  if (CAMPAIGN_LABEL[type]) return CAMPAIGN_LABEL[type];
  if (type.endsWith("_leaderboard")) return "排行榜";
  return type;
}

export default function AdminCouponsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";
  const initialUserId = searchParams.get("user_id") ?? "";
  const initialStatus = (searchParams.get("status") as StatusFilter | null) ?? "all";

  const [statusFilter, setStatusFilter] = useState<StatusFilter>(
    ["all", "active", "used", "expired"].includes(initialStatus) ? initialStatus : "all"
  );
  const [campaignFilter, setCampaignFilter] = useState(searchParams.get("campaign_type") ?? "");
  const [searchInput, setSearchInput] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery);
  const [userIdFilter] = useState(initialUserId);
  const [offset, setOffset] = useState(0);
  const [result, setResult] = useState<AdminCouponsListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);

  const [issueUserId, setIssueUserId] = useState(initialUserId);
  const [issueTitle, setIssueTitle] = useState("店长关怀券");
  const [issueDiscount, setIssueDiscount] = useState("5");
  const [issueMinSpend, setIssueMinSpend] = useState("50");
  const [issueDays, setIssueDays] = useState("14");
  const [issuing, setIssuing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setResult(
        await adminApi.getCoupons({
          status: statusFilter === "all" ? undefined : statusFilter,
          campaign_type: campaignFilter || undefined,
          q: query || undefined,
          user_id: userIdFilter || undefined,
          limit: 30,
          offset,
        })
      );
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, campaignFilter, query, userIdFilter, offset]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (userIdFilter) params.set("user_id", userIdFilter);
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (campaignFilter) params.set("campaign_type", campaignFilter);
    setSearchParams(params, { replace: true });
  }, [query, userIdFilter, statusFilter, campaignFilter, setSearchParams]);

  const handleSearch = () => {
    setQuery(searchInput.trim());
    setOffset(0);
  };

  const handleIssue = async () => {
    if (!issueUserId.trim()) {
      setError("请填写会员 user_id");
      return;
    }
    setIssuing(true);
    setMessage(null);
    setError(null);
    try {
      const data = await adminApi.issueCoupon({
        user_id: issueUserId.trim(),
        title: issueTitle.trim(),
        discount_yuan: Number(issueDiscount),
        min_spend_yuan: Number(issueMinSpend),
        expires_days: Number(issueDays),
      });
      setMessage(`已发券 ${data.coupon.code} 给 ${data.coupon.member_display_name}`);
      await load();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "发券失败");
    } finally {
      setIssuing(false);
    }
  };

  const handleRevoke = async (coupon: AdminCouponListItem) => {
    const reason = window.prompt("作废原因（可选）", "") ?? "";
    setActingId(coupon.coupon_id);
    setMessage(null);
    setError(null);
    try {
      await adminApi.revokeCoupon(coupon.coupon_id, reason || undefined);
      setMessage(`券 ${coupon.code} 已作废`);
      await load();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "作废失败");
    } finally {
      setActingId(null);
    }
  };

  const totalPages = result ? Math.max(1, Math.ceil(result.total / result.limit)) : 1;
  const currentPage = result ? Math.floor(result.offset / result.limit) + 1 : 1;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">优惠券管理</h2>
        <p className="text-sm text-gray-500">查询、手工发券、作废；到店核销请用核销台</p>
        <Link
          to="/admin/redeem"
          className="mt-2 inline-block text-sm font-medium text-emerald-600 underline"
        >
          打开核销台 →
        </Link>
      </div>

      {userIdFilter && (
        <div className="rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-sm text-blue-800">
          仅显示会员 <span className="font-mono">{userIdFilter}</span>
          <Link to="/admin/coupons" className="ml-2 underline">
            查看全部
          </Link>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {message}
        </div>
      )}

      {result && (
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            ["有效", result.summary.active],
            ["已核销", result.summary.used],
            ["已过期", result.summary.expired],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-white p-4 ring-1 ring-gray-200">
              <p className="text-sm text-gray-500">{label}</p>
              <p className="mt-1 text-2xl font-semibold text-gray-900">{value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-gray-200 bg-white p-4">
          <h3 className="font-semibold text-gray-900">到店核销</h3>
          <p className="mt-2 text-sm text-gray-600">
            会员出示券码时，请统一在核销台查码并确认，支持优惠券与客诉换货码。
          </p>
          <Link
            to="/admin/redeem"
            className="mt-3 inline-block rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white"
          >
            前往核销台
          </Link>
        </section>

        <section className="rounded-xl border border-gray-200 bg-white p-4">
          <h3 className="font-semibold text-gray-900">手工发券</h3>
          <div className="mt-3 space-y-2">
            <input
              value={issueUserId}
              onChange={(e) => setIssueUserId(e.target.value)}
              placeholder="会员 user_id"
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm font-mono"
            />
            <input
              value={issueTitle}
              onChange={(e) => setIssueTitle(e.target.value)}
              placeholder="券标题"
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                value={issueDiscount}
                onChange={(e) => setIssueDiscount(e.target.value)}
                placeholder="减免"
                className="rounded-lg border border-gray-200 px-3 py-2 text-sm"
              />
              <input
                value={issueMinSpend}
                onChange={(e) => setIssueMinSpend(e.target.value)}
                placeholder="门槛"
                className="rounded-lg border border-gray-200 px-3 py-2 text-sm"
              />
              <input
                value={issueDays}
                onChange={(e) => setIssueDays(e.target.value)}
                placeholder="有效天数"
                className="rounded-lg border border-gray-200 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="button"
              disabled={issuing}
              onClick={() => void handleIssue()}
              className="w-full rounded-lg bg-emerald-600 py-2 text-sm text-white disabled:opacity-50"
            >
              {issuing ? "发放中…" : "发放优惠券"}
            </button>
          </div>
        </section>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(["all", "active", "used", "expired"] as StatusFilter[]).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setStatusFilter(value);
              setOffset(0);
            }}
            className={[
              "rounded-full px-3 py-1 text-sm",
              statusFilter === value ? "bg-emerald-600 text-white" : "bg-gray-100 text-gray-600",
            ].join(" ")}
          >
            {value === "all" ? "全部" : STATUS_LABEL[value]}
          </button>
        ))}
        <select
          value={campaignFilter}
          onChange={(e) => {
            setCampaignFilter(e.target.value);
            setOffset(0);
          }}
          className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm"
        >
          <option value="">全部活动</option>
          {(result?.campaign_types ?? []).map((type) => (
            <option key={type} value={type}>
              {campaignLabel(type)}
            </option>
          ))}
        </select>
      </div>

      <div className="flex max-w-2xl gap-2">
        <input
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSearch();
          }}
          placeholder="券码、标题、会员昵称/手机…"
          className="min-w-0 flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={handleSearch}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm text-white"
        >
          搜索
        </button>
      </div>

      <section className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-gray-100 bg-gray-50 text-xs text-gray-500">
            <tr>
              <th className="px-3 py-2">券码 / 标题</th>
              <th className="px-3 py-2">会员</th>
              <th className="px-3 py-2">面额</th>
              <th className="px-3 py-2">状态</th>
              <th className="px-3 py-2">活动</th>
              <th className="px-3 py-2">操作</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-gray-400">
                  加载中…
                </td>
              </tr>
            )}
            {!loading && result?.coupons.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-gray-400">
                  暂无优惠券
                </td>
              </tr>
            )}
            {result?.coupons.map((coupon) => (
              <tr key={coupon.coupon_id} className="border-b border-gray-50">
                <td className="px-3 py-2">
                  <p className="font-mono text-xs font-medium text-gray-900">{coupon.code}</p>
                  <p className="text-xs text-gray-600">{coupon.title}</p>
                  <p className="text-[10px] text-gray-400">
                    至 {formatTime(coupon.expires_at)}
                  </p>
                </td>
                <td className="px-3 py-2">
                  <Link
                    to={`/admin/members/${coupon.user_id}`}
                    className="text-emerald-700 hover:underline"
                  >
                    {coupon.member_display_name}
                  </Link>
                </td>
                <td className="px-3 py-2 whitespace-nowrap text-xs">
                  满 {coupon.min_spend_yuan} 减 {coupon.discount_yuan}
                </td>
                <td className="px-3 py-2 text-xs">{STATUS_LABEL[coupon.status]}</td>
                <td className="px-3 py-2 text-xs text-gray-600">
                  {campaignLabel(coupon.campaign_type)}
                </td>
                <td className="px-3 py-2">
                  {coupon.status === "active" && (
                    <button
                      type="button"
                      disabled={actingId === coupon.coupon_id}
                      onClick={() => void handleRevoke(coupon)}
                      className="text-xs text-amber-700 disabled:opacity-50"
                    >
                      作废
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {result && result.total > result.limit && (
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-gray-500">
            第 {currentPage} / {totalPages} 页 · 共 {result.total} 张
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={offset <= 0 || loading}
              onClick={() => setOffset(Math.max(0, offset - result.limit))}
              className="rounded-lg border border-gray-200 px-3 py-1.5 disabled:opacity-50"
            >
              上一页
            </button>
            <button
              type="button"
              disabled={offset + result.limit >= result.total || loading}
              onClick={() => setOffset(offset + result.limit)}
              className="rounded-lg border border-gray-200 px-3 py-1.5 disabled:opacity-50"
            >
              下一页
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
