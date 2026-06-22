import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AdminApiError, adminApi } from "../../api/admin";
import AdminFamilyProfilePanel from "../../components/admin/AdminFamilyProfilePanel";
import type { AdminMemberDetail, AdminMemberHabitTagsSnapshot } from "../../types/api";
import { formatPriceYuan } from "../../utils/price";

const COMPLAINT_STATUS: Record<string, string> = {
  submitted: "已提交",
  pending_evidence: "待补凭证",
  pending_manager: "待店长",
  pending_human: "待人工",
  approved: "已批准",
  rejected: "已驳回",
  redeemed: "已核销",
  expired: "已过期",
  cancelled: "已撤销",
  closed: "已关闭",
};

const COUPON_STATUS: Record<string, string> = {
  active: "有效",
  used: "已使用",
  expired: "已过期",
};

function formatTime(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString();
}

export default function AdminMemberDetailPage() {
  const { userId } = useParams<{ userId: string }>();
  const [detail, setDetail] = useState<AdminMemberDetail | null>(null);
  const [habitTags, setHabitTags] = useState<AdminMemberHabitTagsSnapshot | null>(null);
  const [habitRefreshing, setHabitRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.getMemberDetail(userId);
      setDetail(data);
      setHabitTags(data.habit_tags);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function refreshHabitTags() {
    if (!userId) return;
    setHabitRefreshing(true);
    try {
      const data = await adminApi.refreshMemberHabitTags(userId);
      setHabitTags(data);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "刷新习惯标签失败");
    } finally {
      setHabitRefreshing(false);
    }
  }

  if (!userId) {
    return <p className="text-sm text-gray-500">缺少用户 ID</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link to="/admin/members" className="text-sm text-emerald-600">
          ← 返回会员列表
        </Link>
        <h2 className="text-lg font-semibold text-gray-900">会员详情</h2>
      </div>

      {loading && <p className="text-sm text-gray-500">加载中…</p>}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      {detail && (
        <>
          <section className="rounded-xl border border-gray-200 bg-white p-4">
            <h3 className="font-semibold text-gray-900">{detail.member.display_name}</h3>
            <p className="font-mono text-xs text-gray-400">{detail.member.user_id}</p>
            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-gray-500">登录方式</dt>
                <dd>{detail.member.auth_provider === "wechat" ? "微信" : "匿名"}</dd>
              </div>
              <div>
                <dt className="text-gray-500">手机号</dt>
                <dd>{detail.member.phone ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-gray-500">POS 会员卡</dt>
                <dd>
                  {detail.member.pos_member_card_no
                    ? `${detail.member.pos_member_card_no}${
                        detail.member.pos_member_tier
                          ? ` · ${detail.member.pos_member_tier}`
                          : ""
                      }`
                    : "未绑定"}
                </dd>
              </div>
              <div>
                <dt className="text-gray-500">积分</dt>
                <dd>{detail.member.pos_member_points ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-gray-500">家庭人数</dt>
                <dd>{detail.member.family_size} 人</dd>
              </div>
              <div>
                <dt className="text-gray-500">档案完善时间</dt>
                <dd>{formatTime(detail.member.family_profile_completed_at)}</dd>
              </div>
              <div>
                <dt className="text-gray-500">消费笔数</dt>
                <dd>{detail.member.purchase_count} 笔</dd>
              </div>
              <div>
                <dt className="text-gray-500">最近消费</dt>
                <dd>{formatTime(detail.member.last_purchase_at)}</dd>
              </div>
            </dl>
            {detail.member.health_preferences.length > 0 && (
              <div className="mt-3">
                <p className="text-xs text-gray-500">账户健康偏好（未用家庭档案时）</p>
                <p className="mt-1 text-sm text-gray-700">
                  {detail.member.health_preferences.join("、")}
                </p>
              </div>
            )}
          </section>

          <AdminFamilyProfilePanel
            profile={detail.family_profile}
            familySize={detail.member.family_size}
          />

          <section className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-semibold text-gray-900">习惯标签</h3>
                <p className="mt-0.5 text-xs text-gray-500">
                  用于推荐引擎 habit_match 特征 · 购后/档案/POS 绑定后自动刷新
                </p>
              </div>
              <button
                type="button"
                disabled={habitRefreshing}
                onClick={() => void refreshHabitTags()}
                className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-gray-700 disabled:opacity-50"
              >
                {habitRefreshing ? "刷新中…" : "立即重算"}
              </button>
            </div>
            {habitTags?.computed_at && (
              <p className="mt-2 text-xs text-gray-400">
                计算于 {formatTime(habitTags.computed_at)}
              </p>
            )}
            {!habitTags || habitTags.tags.length === 0 ? (
              <p className="mt-3 text-sm text-gray-500">暂无习惯标签（需 POS 消费或行为数据）</p>
            ) : (
              <ul className="mt-3 flex flex-wrap gap-2">
                {habitTags.tags.map((tag) => (
                  <li
                    key={tag.tag_key}
                    className="rounded-full bg-emerald-50 px-3 py-1 text-xs text-emerald-800 ring-1 ring-emerald-100"
                    title={JSON.stringify(tag.evidence)}
                  >
                    {tag.tag_label}
                    <span className="ml-1 text-emerald-600">({tag.confidence})</span>
                  </li>
                ))}
              </ul>
            )}
            {habitTags && habitTags.top_staple_product_ids.length > 0 && (
              <p className="mt-3 text-xs text-gray-500">
                常购 SKU：{habitTags.top_staple_product_ids.join("、")}
              </p>
            )}
            {habitTags?.list_match && habitTags.list_match.session_count > 0 && (
              <p className="mt-2 text-xs text-gray-500">
                清单匹配率：{habitTags.list_match.high_match_sessions}/
                {habitTags.list_match.session_count} 次 ≥60%，均值{" "}
                {Math.round(habitTags.list_match.avg_match_rate * 100)}%
              </p>
            )}
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold text-gray-900">优惠券</h3>
              <Link
                to={`/admin/coupons?user_id=${encodeURIComponent(detail.member.user_id)}`}
                className="text-xs text-emerald-600 underline"
              >
                管理全部券
              </Link>
            </div>
            {detail.coupons.length === 0 ? (
              <p className="mt-2 text-sm text-gray-500">暂无优惠券记录</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {detail.coupons.map((coupon) => (
                  <li
                    key={coupon.coupon_id}
                    className="rounded-lg bg-gray-50 px-3 py-2 text-sm ring-1 ring-gray-100"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-gray-900">{coupon.title}</span>
                      <span className="text-xs text-gray-500">
                        {COUPON_STATUS[coupon.status] ?? coupon.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-gray-600">
                      码 {coupon.code} · ¥{coupon.discount_yuan} 满 ¥{coupon.min_spend_yuan} ·{" "}
                      {coupon.campaign_type === "family_profile_complete"
                        ? "家庭档案活动"
                        : coupon.campaign_type}
                    </p>
                    <p className="text-xs text-gray-400">
                      发放 {formatTime(coupon.issued_at)} · 到期 {formatTime(coupon.expires_at)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold text-gray-900">客诉记录</h3>
              <Link to="/admin/complaints" className="text-xs text-emerald-600 underline">
                去客诉台
              </Link>
            </div>
            {detail.complaints.length === 0 ? (
              <p className="mt-2 text-sm text-gray-500">暂无客诉</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {detail.complaints.map((ticket) => (
                  <li
                    key={ticket.ticket_id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2 text-sm"
                  >
                    <span className="text-gray-800">{ticket.product_name}</span>
                    <span className="text-xs text-gray-500">
                      {COMPLAINT_STATUS[ticket.status] ?? ticket.status} ·{" "}
                      {formatTime(ticket.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold text-gray-900">最近消费</h3>
              <Link
                to={`/admin/purchases?user_id=${encodeURIComponent(detail.member.user_id)}`}
                className="text-xs text-emerald-600 underline"
              >
                查看全部订单
              </Link>
            </div>
            {detail.recent_purchases.length === 0 ? (
              <p className="mt-2 text-sm text-gray-500">暂无消费记录</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {detail.recent_purchases.map((purchase) => (
                  <li
                    key={purchase.purchase_id}
                    className="rounded-lg bg-gray-50 px-3 py-2 text-sm ring-1 ring-gray-100"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-gray-600">{formatTime(purchase.purchased_at)}</span>
                      <span className="font-semibold text-gray-900">
                        {formatPriceYuan(purchase.total_amount)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-gray-500">
                      {purchase.product_names.join("、")}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
