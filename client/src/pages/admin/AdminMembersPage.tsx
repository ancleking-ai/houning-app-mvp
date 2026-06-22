import { Fragment, useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AdminApiError, adminApi } from "../../api/admin";
import type { AdminMemberSummary, AdminMembersOverview, PosPurchase } from "../../types/api";
import { formatPriceYuan } from "../../utils/price";

function formatTime(value: string | null): string {
  if (!value) {
    return "—";
  }
  return new Date(value).toLocaleString();
}

export default function AdminMembersPage() {
  const [overview, setOverview] = useState<AdminMembersOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [purchases, setPurchases] = useState<PosPurchase[]>([]);
  const [purchasesLoading, setPurchasesLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setOverview(await adminApi.getMembers(80, query || undefined));
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSearch = () => {
    setQuery(searchInput.trim());
    setExpandedId(null);
    setPurchases([]);
  };

  const togglePurchases = async (member: AdminMemberSummary) => {
    if (expandedId === member.user_id) {
      setExpandedId(null);
      setPurchases([]);
      return;
    }

    setExpandedId(member.user_id);
    setPurchasesLoading(true);
    setError(null);
    try {
      const data = await adminApi.getMemberPurchases(member.user_id, 5);
      setPurchases(data.purchases);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "加载消费记录失败");
      setPurchases([]);
    } finally {
      setPurchasesLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">会员管理</h2>
          <p className="text-sm text-gray-500">搜索昵称、手机号、会员卡或用户 ID</p>
        </div>
        <div className="flex w-full max-w-md gap-2 sm:w-auto">
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSearch();
            }}
            placeholder="搜索会员…"
            className="min-w-0 flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={handleSearch}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm text-white"
          >
            搜索
          </button>
          {query && (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                setQuery("");
              }}
              className="rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-600"
            >
              清除
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {loading && <p className="text-sm text-gray-500">加载会员...</p>}

      {overview && (
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            ["注册用户", overview.total_users],
            ["微信登录", overview.wechat_users],
            ["POS 绑定", overview.pos_bound_users],
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200"
            >
              <p className="text-sm text-gray-500">{label}</p>
              <p className="mt-1 text-2xl font-semibold text-gray-900">{value}</p>
            </div>
          ))}
        </div>
      )}

      {overview && overview.query && (
        <p className="text-sm text-gray-500">
          搜索「{overview.query}」共 {overview.members.length} 条结果
        </p>
      )}

      <section className="overflow-x-auto rounded-2xl bg-white shadow-sm ring-1 ring-gray-200">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-gray-200 bg-gray-50 text-xs text-gray-500">
            <tr>
              <th className="px-3 py-2">用户</th>
              <th className="px-3 py-2">登录</th>
              <th className="px-3 py-2">POS / 积分</th>
              <th className="px-3 py-2">消费</th>
              <th className="px-3 py-2">最近活跃</th>
              <th className="px-3 py-2">操作</th>
            </tr>
          </thead>
          <tbody>
            {overview?.members.map((member) => (
              <Fragment key={member.user_id}>
                <tr className="border-b border-gray-100">
                  <td className="px-3 py-2">
                    <p className="font-medium text-gray-900">{member.display_name}</p>
                    <p className="font-mono text-[10px] text-gray-400">{member.user_id}</p>
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-600">
                    {member.auth_provider === "wechat" ? "微信" : "匿名"}
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-600">
                    {member.pos_member_card_no ? (
                      <>
                        {member.pos_member_card_no}
                        {member.pos_member_tier && (
                          <span className="ml-1 text-gray-400">· {member.pos_member_tier}</span>
                        )}
                        {member.pos_member_points !== null && (
                          <span className="mt-0.5 block text-gray-500">
                            积分 {member.pos_member_points}
                          </span>
                        )}
                      </>
                    ) : (
                      "未绑定"
                    )}
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-600">
                    {member.purchase_count} 笔
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-500">
                    {formatTime(member.updated_at)}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-2">
                      <Link
                        to={`/admin/members/${member.user_id}`}
                        className="text-xs font-medium text-emerald-600"
                      >
                        详情
                      </Link>
                      {member.purchase_count > 0 && (
                        <button
                          type="button"
                          onClick={() => void togglePurchases(member)}
                          className="text-xs text-gray-500"
                        >
                          {expandedId === member.user_id ? "收起" : "消费"}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
                {expandedId === member.user_id && (
                  <tr className="bg-gray-50">
                    <td colSpan={6} className="px-3 py-3">
                      {purchasesLoading ? (
                        <p className="text-xs text-gray-500">加载消费记录...</p>
                      ) : purchases.length === 0 ? (
                        <p className="text-xs text-gray-500">暂无记录</p>
                      ) : (
                        <ul className="space-y-2">
                          {purchases.map((purchase) => (
                            <li
                              key={purchase.purchase_id}
                              className="rounded-lg bg-white px-3 py-2 text-xs ring-1 ring-gray-200"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-gray-700">
                                  {formatTime(purchase.purchased_at)}
                                </span>
                                <span className="font-semibold text-gray-900">
                                  {formatPriceYuan(purchase.total_amount)}
                                </span>
                              </div>
                              <p className="mt-1 text-gray-500">
                                {purchase.product_names.join("、")}
                              </p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
        {overview && overview.members.length === 0 && (
          <p className="px-4 py-8 text-center text-sm text-gray-500">
            {overview.query ? "未找到匹配会员" : "暂无用户数据"}
          </p>
        )}
      </section>
    </div>
  );
}
