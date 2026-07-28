import type { PostPurchaseStep } from "./PostPurchaseStepBar";

const DEFAULT_HINTS: Record<PostPurchaseStep, string> = {
  purchase: "确认订单并支付后，将根据所购商品推荐可做的拿手菜",
  recipes: "点一道想做的菜，进入详情查看步骤；也可先加入今晚菜单",
  detail: "看完做法后，加入今晚菜单，再生成做菜清单",
  list: "清单会按货架分区；已买到的食材会标注，缺的下次可补购",
};

interface PostPurchaseFlowHintProps {
  step: PostPurchaseStep;
  message?: string;
  className?: string;
}

export default function PostPurchaseFlowHint({
  step,
  message,
  className = "mx-3 mt-2",
}: PostPurchaseFlowHintProps) {
  return (
    <p
      className={`rounded-lg bg-[#fff8f0] px-3 py-2 text-[11px] leading-relaxed text-[#8a4b12] ring-1 ring-[#ffe4c4] ${className}`.trim()}
    >
      {message ?? DEFAULT_HINTS[step]}
    </p>
  );
}
