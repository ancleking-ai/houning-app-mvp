import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api/client";
import { ErrorState, LoadingState } from "../components/AsyncState";
import ElderOrderProgress, {
  statusToElderStep,
} from "../components/elder/ElderOrderProgress";
import HouningClosingNoteCard from "../components/postPurchase/HouningClosingNoteCard";
import MpNavBar, { MpCellGroup, MpPage } from "../components/mp";
import { useUser } from "../context/UserContext";
import type { DeliveryOrder, HouningClosingNote, MemberPosOrderDetail } from "../types/api";
import { trackEvent } from "../utils/analytics";

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface OrderDetailViewProps {
  title: string;
  subtitle: string;
  purchasedAt: string;
  totalAmount: number;
  productLines: { id: string; name: string; price?: number }[];
  metaLines: string[];
  closingNote: HouningClosingNote | null;
  orderStatus?: DeliveryOrder["status"];
  orderId?: string;
}

function OrderDetailView({
  title,
  subtitle,
  purchasedAt,
  totalAmount,
  productLines,
  metaLines,
  closingNote,
  orderStatus,
  orderId,
}: OrderDetailViewProps) {
  const navigate = useNavigate();
  const { isElderMode } = useUser();

  useEffect(() => {
    if (isElderMode && orderId && orderStatus) {
      trackEvent("elder_order_progress_view", {
        order_id: orderId,
        status: orderStatus,
      });
    }
  }, [isElderMode, orderId, orderStatus]);

  return (
    <MpPage>
      <MpNavBar
        title={title}
        subtitle={subtitle}
        showBack
        onBack={() => navigate("/settings/orders")}
      />

      {isElderMode && orderStatus && (
        <div className="mx-3 mt-3 rounded-xl border border-[#E5E5E5] bg-white px-4 py-4">
          <p className="mb-3 text-xl font-bold text-[#111111]">配送进度</p>
          <ElderOrderProgress activeStep={statusToElderStep(orderStatus)} />
        </div>
      )}

      <div className="mx-3 mt-2 rounded-xl bg-white px-4 py-3 shadow-sm">
        <p
          className={
            isElderMode
              ? "text-base text-[#333333]"
              : "text-wx-xs text-wx-secondary"
          }
        >
          {formatWhen(purchasedAt)}
        </p>
        <p
          className={
            isElderMode
              ? "mt-1 text-2xl font-bold text-[#111111]"
              : "mt-1 text-lg font-semibold text-wx-text"
          }
        >
          ¥{totalAmount.toFixed(2)}
        </p>
        {metaLines.map((line) => (
          <p
            key={line}
            className={
              isElderMode
                ? "mt-1 text-lg text-[#333333]"
                : "mt-1 text-wx-sm text-wx-secondary"
            }
          >
            {line}
          </p>
        ))}
      </div>

      {closingNote && !isElderMode && (
        <div className="mx-3 mt-3">
          <HouningClosingNoteCard body={closingNote.full_text} />
        </div>
      )}

      <div className="mt-3">
        <MpCellGroup>
        {productLines.map((item) => (
          <div key={item.id} className="mp-cell items-start py-3">
            <div className="min-w-0 flex-1">
              <div className="mp-cell-label">{item.name}</div>
              {item.price != null && (
                <div className="mt-1 text-wx-sm text-wx-red">¥{item.price.toFixed(2)}</div>
              )}
            </div>
          </div>
        ))}
        </MpCellGroup>
      </div>

      {closingNote && !isElderMode && (
        <div className="mx-3 mt-4 mb-6">
          <Link to="/recommendations" className="mp-btn-primary block w-full py-3 text-center text-wx-sm">
            查看拿手菜推荐
          </Link>
        </div>
      )}

      {isElderMode && (
        <div className="mx-3 mt-4 mb-6">
          <Link
            to="/"
            className="elder-btn-primary flex min-h-[52px] items-center justify-center rounded-xl text-lg"
          >
            回首页继续选购
          </Link>
        </div>
      )}
    </MpPage>
  );
}

export function DeliveryOrderDetailPage() {
  const navigate = useNavigate();
  const { orderId } = useParams<{ orderId: string }>();
  const { user } = useUser();
  const [order, setOrder] = useState<DeliveryOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user?.user_id || !orderId) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { order: data } = await api.getDeliveryOrderDetail(user.user_id, orderId);
      setOrder(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [orderId, user?.user_id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <MpPage>
        <MpNavBar title="订单详情" showBack onBack={() => navigate("/settings/orders")} />
        <LoadingState text="加载订单…" />
      </MpPage>
    );
  }

  if (error || !order) {
    return (
      <MpPage>
        <MpNavBar title="订单详情" showBack onBack={() => navigate("/settings/orders")} />
        <ErrorState message={error ?? "订单不存在"} onRetry={() => void load()} />
      </MpPage>
    );
  }

  return (
    <OrderDetailView
      title="配送订单"
      subtitle={`订单 ${order.order_id.slice(0, 8)}…`}
      purchasedAt={order.paid_at ?? order.created_at}
      totalAmount={order.total_amount}
      productLines={order.line_items.map((item) => ({
        id: item.product_id,
        name: item.product_name,
        price: item.price,
      }))}
      metaLines={[
        `收货：${order.contact_name} ${order.contact_phone}`,
        `地址：${order.delivery_address}`,
        `时段：${order.delivery_slot_label}`,
      ]}
      closingNote={order.houning_closing_note ?? null}
      orderStatus={order.status}
      orderId={order.order_id}
    />
  );
}

export function PosOrderDetailPage() {
  const navigate = useNavigate();
  const { purchaseId } = useParams<{ purchaseId: string }>();
  const { user } = useUser();
  const [order, setOrder] = useState<MemberPosOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user?.user_id || !purchaseId) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { order: data } = await api.getPosOrderDetail(user.user_id, purchaseId);
      setOrder(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [purchaseId, user?.user_id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <MpPage>
        <MpNavBar title="订单详情" showBack onBack={() => navigate("/settings/orders")} />
        <LoadingState text="加载订单…" />
      </MpPage>
    );
  }

  if (error || !order) {
    return (
      <MpPage>
        <MpNavBar title="订单详情" showBack onBack={() => navigate("/settings/orders")} />
        <ErrorState message={error ?? "订单不存在"} onRetry={() => void load()} />
      </MpPage>
    );
  }

  return (
    <OrderDetailView
      title="门店订单"
      subtitle={order.receipt_no ? `小票 ${order.receipt_no}` : "门店收银"}
      purchasedAt={order.purchased_at}
      totalAmount={order.total_amount}
      productLines={order.product_names.map((name, index) => ({
        id: order.product_ids[index] ?? `${index}`,
        name,
      }))}
      metaLines={["到店消费 · 厚宁生活超市"]}
      closingNote={order.houning_closing_note}
    />
  );
}
