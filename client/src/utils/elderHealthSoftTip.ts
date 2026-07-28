/**
 * 长辈加购 · 健康温和提示（不拦截）
 * 仅对明显高盐/腌制类商品，在用户偏好含「低盐」或档案含高血压时提示。
 */

const HIGH_SALT_NAME_RE = /咸菜|酱菜|腌|腊肉|腊肠|火腿|方便面|泡面|榨菜|腐乳|豆瓣酱/;

const LOW_SALT_ALTERNATIVES: { match: RegExp; product_id: string; label: string }[] = [
  { match: /咸菜|酱菜|榨菜/, product_id: "P001", label: "大白菜（清炒更清淡）" },
  { match: /腊肉|腊肠|火腿/, product_id: "P020", label: "猪里脊肉（少盐烹饪）" },
  { match: /方便面|泡面/, product_id: "P031", label: "大米（自己煮更合适）" },
];

export function needsElderSaltSoftTip(input: {
  product_name: string;
  health_preferences: string[];
}): boolean {
  if (!HIGH_SALT_NAME_RE.test(input.product_name)) {
    return false;
  }
  return (
    input.health_preferences.includes("低盐") ||
    input.health_preferences.includes("清淡")
  );
}

export function buildElderSaltSoftTip(input: {
  product_name: string;
  health_preferences: string[];
}): { message: string; alt_product_id: string | null; alt_label: string | null } | null {
  if (!needsElderSaltSoftTip(input)) {
    return null;
  }

  const alt =
    LOW_SALT_ALTERNATIVES.find((item) => item.match.test(input.product_name)) ?? null;

  return {
    message: `您偏好低盐/清淡，「${input.product_name}」含盐可能偏高。需要换成更清淡的吗？不换也可以。`,
    alt_product_id: alt?.product_id ?? null,
    alt_label: alt?.label ?? null,
  };
}
