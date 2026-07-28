import { speakText } from "./speechSynthesis";

export type ElderFeedbackEvent =
  | "cart_add"
  | "cart_remove"
  | "checkout_confirm_open"
  | "pay_success"
  | "pay_fail";

const SCRIPTS: Record<ElderFeedbackEvent, (params: Record<string, string>) => string> = {
  cart_add: ({ name }) => `已经帮您把 ${name} 加入清单了`,
  cart_remove: ({ name }) => `已经帮您移除了 ${name}`,
  checkout_confirm_open: () => "请听订单确认",
  pay_success: ({ amount, slot }) =>
    `已经帮您下单啦，实付 ${amount} 元，${slot} 送达`,
  pay_fail: () => "支付没成功，您可以点再试一次，或找店员帮忙",
};

export function speakElderFeedback(
  event: ElderFeedbackEvent,
  params: Record<string, string> = {}
): void {
  const line = SCRIPTS[event](params);
  if (line.trim()) {
    speakText(line);
  }
}
