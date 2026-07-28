import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { ErrorState, LoadingState } from "../components/AsyncState";
import MpNavBar, { MpCellGroup, MpPage } from "../components/mp";
import { useUser } from "../context/UserContext";
import type { MemberOrderSummary } from "../types/api";

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toLocaleString("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function channelLabel(channel: MemberOrderSummary["channel"]): string {
  return channel === "online_delivery" ? "线上配送" : "门店收银";
}

function orderDetailPath(order: MemberOrderSummary): string {
  if (order.channel === "store_pos") {
    return `/settings/orders/pos/${order.ref_id}`;
  }
  return `/settings/orders/${order.ref_id}`;
}

export default function OrdersPage() {
  const navigate = useNavigate();
  const { user } = useUser();
  const [orders, setOrders] = useState<MemberOrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user?.user_id) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { orders: rows } = await api.listMemberOrders(user.user_id);
      setOrders(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [user?.user_id]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <MpPage>
      <MpNavBar
        title="我的订单"
        subtitle="线上配送与门店消费记录"
        showBack
        onBack={() => navigate("/settings")}
      />

      {loading && <LoadingState text="加载订单…" />}
      {error && <ErrorState message={error} onRetry={() => void load()} />}

      {!loading && !error && orders.length === 0 && (
        <p className="px-4 py-8 text-center text-wx-sm text-wx-secondary">
          暂无订单记录，完成一次配送或门店消费后会出现在这里
        </p>
      )}

      {!loading && !error && orders.length > 0 && (
        <div className="mt-2">
          <MpCellGroup>
          {orders.map((order) => (
            <Link
              key={`${order.channel}-${order.ref_id}`}
              to={orderDetailPath(order)}
              className="mp-cell block py-3 text-left"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="mp-cell-label">{channelLabel(order.channel)}</span>
                    {order.has_closing_note && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] text-amber-900">
                        有关怀语
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-wx-sm text-wx-secondary">
                    {order.product_count} 件商品 · ¥{order.total_amount.toFixed(2)}
                  </p>
                  {order.closing_note_preview && (
                    <p className="mt-1 line-clamp-2 text-wx-xs leading-relaxed text-amber-900/70">
                      💌 {order.closing_note_preview}
                    </p>
                  )}
                  <p className="mt-1 text-wx-xs text-wx-secondary/70">{formatWhen(order.purchased_at)}</p>
                </div>
                <span className="mp-cell-arrow shrink-0">›</span>
              </div>
            </Link>
          ))}
          </MpCellGroup>
        </div>
      )}
    </MpPage>
  );
}
