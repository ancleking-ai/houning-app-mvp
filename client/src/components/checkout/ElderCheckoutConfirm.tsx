import ElderConfirmDialog from "../elder/ElderConfirmDialog";
import { formatPriceYuan } from "../../utils/price";
import type { Product } from "../../types/api";

interface ElderCheckoutConfirmProps {
  open: boolean;
  contactName: string;
  contactPhone: string;
  deliveryAddress: string;
  deliverySlotLabel: string;
  items: Product[];
  payable: number;
  onConfirm: () => void;
  onCancel: () => void;
}

function buildCheckoutSummary(
  input: Omit<ElderCheckoutConfirmProps, "open" | "onConfirm" | "onCancel">
): string {
  const itemLines = input.items.map((item) => item.product_name).join("、");
  return [
    "请听订单确认。",
    `共 ${input.items.length} 件商品：${itemLines}。`,
    `实付 ${formatPriceYuan(input.payable)}。`,
    `送到 ${input.deliveryAddress}。`,
    `收货人 ${input.contactName}，手机 ${input.contactPhone}。`,
    `配送时段 ${input.deliverySlotLabel}。`,
    "确认无误请点下方绿色按钮完成支付。",
  ].join("");
}

export default function ElderCheckoutConfirm({
  open,
  contactName,
  contactPhone,
  deliveryAddress,
  deliverySlotLabel,
  items,
  payable,
  onConfirm,
  onCancel,
}: ElderCheckoutConfirmProps) {
  const summary = buildCheckoutSummary({
    contactName,
    contactPhone,
    deliveryAddress,
    deliverySlotLabel,
    items,
    payable,
  });

  return (
    <ElderConfirmDialog
      open={open}
      title="订单确认"
      summary={summary}
      primaryLabel={`确认支付 ${formatPriceYuan(payable)}`}
      secondaryLabel="再检查一下"
      showReplay
      speakOnOpen={false}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}

export { buildCheckoutSummary };
