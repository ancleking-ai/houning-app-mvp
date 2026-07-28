import { useEffect } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import ElderOrderProgress from "../../components/elder/ElderOrderProgress";
import MpNavBar, { MpPage } from "../../components/mp";
import { trackEvent } from "../../utils/analytics";
import { formatPriceYuan } from "../../utils/price";

interface SuccessLocationState {
  payable?: number;
  slot?: string;
}

export default function ElderOrderSuccessPage() {
  const navigate = useNavigate();
  const { orderId } = useParams<{ orderId: string }>();
  const location = useLocation();
  const state = (location.state as SuccessLocationState | null) ?? {};

  useEffect(() => {
    trackEvent("elder_order_progress_view", {
      order_id: orderId ?? null,
      status: "paid",
    });
  }, [orderId]);

  return (
    <MpPage>
      <div className="pb-safe-elder-home">
        <MpNavBar title="下单成功" />

        <div className="mx-3 mt-6 rounded-2xl border border-[#E5E5E5] bg-white px-4 py-8 text-center">
          <p className="text-3xl font-bold text-[#111111]">已经帮您下单啦</p>
          {state.payable != null && (
            <p className="mt-3 text-xl text-[#333333]">
              实付 {formatPriceYuan(Number(state.payable))}
            </p>
          )}
          {state.slot && (
            <p className="mt-2 text-lg text-[#333333]">预计 {state.slot} 送达</p>
          )}

          <ElderOrderProgress activeStep={0} className="mt-8" />
        </div>

        <div className="elder-home-footer">
          <button
            type="button"
            className="elder-btn-primary w-full rounded-xl px-4 py-3 text-lg font-semibold"
            onClick={() => {
              if (orderId) {
                navigate(`/settings/orders/${orderId}`);
              } else {
                navigate("/settings/orders");
              }
            }}
          >
            查看订单
          </button>
          <Link
            to="/"
            className="elder-btn-secondary mt-2 flex min-h-[52px] items-center justify-center rounded-xl text-lg"
          >
            再买常买的
          </Link>
        </div>
      </div>
    </MpPage>
  );
}
