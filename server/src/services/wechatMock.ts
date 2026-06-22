import { randomUUID } from "node:crypto";

export interface WechatTemplatePayload {
  touser: string;
  template_id: string;
  page: string;
  data: Record<string, { value: string }>;
}

export interface WechatMockResult {
  message_id: string;
  channel: "mock_wechat";
  sent_at: string;
}

const TEMPLATE_SHOPPING_LIST = "mock_tpl_shopping_list_v1";

export function sendWechatTemplateMessage(
  payload: WechatTemplatePayload
): WechatMockResult {
  const message_id = randomUUID();
  const sent_at = new Date().toISOString();

  console.log("\n[Mock WeChat] 模板消息已发送");
  console.log(`  message_id: ${message_id}`);
  console.log(`  touser: ${payload.touser}`);
  console.log(`  template_id: ${payload.template_id}`);
  console.log(`  page: ${payload.page}`);
  for (const [key, item] of Object.entries(payload.data)) {
    console.log(`  ${key}: ${item.value}`);
  }
  console.log("");

  return { message_id, channel: "mock_wechat", sent_at };
}

export function buildShoppingListTemplate(params: {
  recipientUserId: string;
  actorName: string;
  summary: string;
  linkPath: string;
}): WechatTemplatePayload {
  return {
    touser: params.recipientUserId,
    template_id: TEMPLATE_SHOPPING_LIST,
    page: params.linkPath,
    data: {
      first: { value: "厚宁超市 · 清单更新提醒" },
      keyword1: { value: params.actorName },
      keyword2: { value: params.summary },
      remark: { value: "点击查看详情" },
    },
  };
}
