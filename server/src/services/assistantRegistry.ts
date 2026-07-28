import type { ChatMessage } from "./chatSessions.js";
import {
  toolComplaintCancel,
  toolComplaintCreate,
  toolComplaintGet,
  toolComplaintMatch,
  toolConfirmProfile,
  toolConfirmElderProfile,
  toolConfirmDelivery,
  toolFamilyProfileGet,
  toolMealSuggest,
  toolPlazaPublishDraft,
  toolPriceCancelWatch,
  toolPriceCreateWatch,
  toolPriceGet,
  toolPriceListWatches,
  toolPriceSearch,
  toolReorderProduct,
  toolAddProductToCart,
  toolSnackAdvice,
} from "./assistantTools.js";

export type AssistantToolName =
  | "price_search"
  | "price_get"
  | "price_create_watch"
  | "price_list_watches"
  | "price_cancel_watch"
  | "complaint_match"
  | "complaint_create"
  | "complaint_get"
  | "complaint_cancel"
  | "confirm_profile"
  | "confirm_elder_profile"
  | "confirm_delivery"
  | "confirm_reorder"
  | "reorder_product"
  | "family_profile_get"
  | "meal_suggest"
  | "snack_advice"
  | "plaza_publish_draft";

export interface AssistantToolDefinition {
  name: AssistantToolName;
  description: string;
  agent: "alert" | "service" | "onboarding" | "kitchen" | "plaza" | "general";
}

export const ASSISTANT_TOOL_REGISTRY: AssistantToolDefinition[] = [
  { name: "price_search", description: "搜索商品", agent: "alert" },
  { name: "price_get", description: "获取商品详情", agent: "alert" },
  { name: "price_create_watch", description: "创建价格监控", agent: "alert" },
  { name: "price_list_watches", description: "列出价格监控", agent: "alert" },
  { name: "price_cancel_watch", description: "取消价格监控", agent: "alert" },
  { name: "complaint_match", description: "匹配购买记录", agent: "service" },
  { name: "complaint_create", description: "创建客诉工单", agent: "service" },
  { name: "complaint_get", description: "查询工单", agent: "service" },
  { name: "complaint_cancel", description: "撤销工单", agent: "service" },
  { name: "confirm_profile", description: "更新家庭档案", agent: "onboarding" },
  { name: "confirm_elder_profile", description: "保存老年会员资料", agent: "onboarding" },
  { name: "confirm_delivery", description: "保存配送地址", agent: "onboarding" },
  { name: "reorder_product", description: "按历史/关键词匹配常买商品", agent: "general" },
  { name: "confirm_reorder", description: "确认将商品加入清单", agent: "general" },
  { name: "family_profile_get", description: "读取家庭成员健康档案", agent: "onboarding" },
  { name: "meal_suggest", description: "按家庭档案推荐菜谱", agent: "kitchen" },
  { name: "snack_advice", description: "零食/饮食建议", agent: "kitchen" },
  { name: "plaza_publish_draft", description: "发布广场晒菜", agent: "plaza" },
];

export function listAssistantTools(): AssistantToolDefinition[] {
  return ASSISTANT_TOOL_REGISTRY;
}

export function executeAssistantTool(
  name: AssistantToolName,
  args: Record<string, unknown>
): unknown {
  switch (name) {
    case "price_search":
      return toolPriceSearch(String(args.query ?? ""));
    case "price_get":
      return toolPriceGet(String(args.product_id));
    case "price_create_watch":
      return toolPriceCreateWatch({
        user_id: String(args.user_id),
        product_id: String(args.product_id),
        watch_type: args.watch_type as "price_lte" | "price_gte" | "on_sale_enter",
        target_price: args.target_price != null ? Number(args.target_price) : null,
        chat_session_id: args.chat_session_id ? String(args.chat_session_id) : null,
      });
    case "price_list_watches":
      return toolPriceListWatches(String(args.user_id));
    case "price_cancel_watch":
      return toolPriceCancelWatch(String(args.watch_id), String(args.user_id));
    case "complaint_match":
      return toolComplaintMatch({
        user_id: String(args.user_id),
        product_id: args.product_id ? String(args.product_id) : null,
        product_name: args.product_name ? String(args.product_name) : undefined,
      });
    case "complaint_create":
      return toolComplaintCreate({
        user_id: String(args.user_id),
        chat_session_id: String(args.chat_session_id),
        complaint_type: args.complaint_type as Parameters<typeof toolComplaintCreate>[0]["complaint_type"],
        description: String(args.description),
        product_id: args.product_id ? String(args.product_id) : null,
        product_name: String(args.product_name),
        purchase_id: args.purchase_id ? String(args.purchase_id) : null,
      });
    case "complaint_get":
      return toolComplaintGet(String(args.ticket_id), String(args.user_id));
    case "complaint_cancel":
      return toolComplaintCancel(String(args.ticket_id), String(args.user_id));
    case "confirm_profile":
      return toolConfirmProfile({
        user_id: String(args.user_id),
        family_size: args.family_size != null ? Number(args.family_size) : undefined,
        health_preferences: Array.isArray(args.health_preferences)
          ? (args.health_preferences as string[])
          : undefined,
      });
    case "confirm_elder_profile":
      return toolConfirmElderProfile({
        user_id: String(args.user_id),
        profile: args.profile as Parameters<typeof toolConfirmElderProfile>[0]["profile"],
      });
    case "confirm_delivery":
      return toolConfirmDelivery({
        user_id: String(args.user_id),
        delivery: args.delivery as Parameters<typeof toolConfirmDelivery>[0]["delivery"],
      });
    case "reorder_product":
      return toolReorderProduct({
        user_id: String(args.user_id),
        query: String(args.query ?? ""),
      });
    case "confirm_reorder":
      return toolAddProductToCart({
        user_id: String(args.user_id),
        product_id: String(args.product_id),
      });
    case "family_profile_get":
      return toolFamilyProfileGet(String(args.user_id));
    case "meal_suggest":
      return toolMealSuggest({
        user_id: String(args.user_id),
        limit: args.limit != null ? Number(args.limit) : undefined,
      });
    case "snack_advice":
      return toolSnackAdvice({
        user_id: String(args.user_id),
        query: String(args.query ?? ""),
      });
    case "plaza_publish_draft":
      return toolPlazaPublishDraft({
        user_id: String(args.user_id),
        caption: String(args.caption ?? ""),
        recipe_id: args.recipe_id ? String(args.recipe_id) : null,
      });
    default: {
      const _exhaustive: never = name;
      throw new Error(`未知工具: ${_exhaustive}`);
    }
  }
}

export type AssistantIntent =
  | "general.greeting"
  | "general.fallback"
  | "service.handoff"
  | "alert.price_watch"
  | "alert.price_watch_list"
  | "service.complaint"
  | "service.complaint_status"
  | "onboarding.profile"
  | "onboarding.elder_profile"
  | "onboarding.delivery"
  | "onboarding.family_profile"
  | "shop.reorder"
  | "shop.photo_identify"
  | "shop.scene_suggest"
  | "kitchen.snack"
  | "kitchen.meal"
  | "plaza.publish"
  | "care.jar"
  | "care.checkin"
  | "care.badge";

export interface AssistantAgentId {
  id: "general" | "alert" | "service" | "onboarding" | "kitchen" | "plaza";
  label: string;
  prompt: string;
}

export const ASSISTANT_AGENTS: Record<AssistantAgentId["id"], AssistantAgentId> = {
  general: {
    id: "general",
    label: "通用小宁",
    prompt: "你是厚宁超市助手小宁，语气亲切，回答简洁。",
  },
  alert: {
    id: "alert",
    label: "价格提醒",
    prompt: "你负责帮会员设置/管理降价提醒，确认前必须展示卡片。",
  },
  service: {
    id: "service",
    label: "客服客诉",
    prompt: "你负责商品售后与换货码，食安问题优先转人工。",
  },
  onboarding: {
    id: "onboarding",
    label: "引导建档",
    prompt:
      "你负责确认家庭人数、健康偏好与家庭成员过敏/忌口档案，修改前需用户卡片确认；未完善档案时引导去完善。",
  },
  kitchen: {
    id: "kitchen",
    label: "饮食建议",
    prompt:
      "你提供一般性饮食与菜谱建议，必须结合家庭过敏/忌口档案过滤推荐，并附带免责声明，不能替代医嘱。",
  },
  plaza: {
    id: "plaza",
    label: "晒菜广场",
    prompt: "你帮助会员把做菜心得发布到邻里广场，发布前需确认。",
  },
};

export function classifyAssistantIntent(text: string): AssistantIntent {
  const lower = text.toLowerCase();
  if (/找店长|人工客服|真人|转人工|找人工|联系店长/.test(text)) {
    return "service.handoff";
  }
  if (/帮我登记|完善资料|个人档案|登记资料|录入信息|我的资料/.test(text)) {
    return "onboarding.elder_profile";
  }
  if (/送货地址|收货地址|配送地址|送到哪|我住在|收货信息|送到家/.test(text)) {
    return "onboarding.delivery";
  }
  if (/拍的|拍一下|空瓶|包装|识别|这是什么/.test(text)) {
    return "shop.photo_identify";
  }
  if (/孙子|孙女|孩子要来|客人来|爱吃的|买点他|家里来人/.test(text)) {
    return "shop.scene_suggest";
  }
  if (
    /买上次|再买|再来|常买|加入清单|加一个|我要买|帮我买|买点|买一|来一袋|来一箱/.test(
      text
    )
  ) {
    return "shop.reorder";
  }
  if (/你好|您好|hi|hello/.test(lower)) {
    return "general.greeting";
  }
  if (/我的监控|价格监控|监控列表/.test(text)) {
    return "alert.price_watch_list";
  }
  if (/降价|价格|通知|监控|特价/.test(text) || /降到|以下/.test(text)) {
    return "alert.price_watch";
  }
  if (/变质|破损|投诉|换货|胀袋|坏了|过期/.test(text)) {
    return "service.complaint";
  }
  if (/客诉|工单/.test(text) && /查询|进度|查看/.test(text)) {
    return "service.complaint_status";
  }
  if (/家庭档案|过敏|忌口|慢性病|成员.*信息|家人.*吃/.test(text)) {
    return "onboarding.family_profile";
  }
  if (/家庭|人数|健康|偏好|(\d)\s*口/.test(text)) {
    return "onboarding.profile";
  }
  if (/今晚|吃什么|推荐.*菜|做什么菜|拿手菜|晚餐|午饭|早餐/.test(text)) {
    return "kitchen.meal";
  }
  if (/零食|晚上吃|怎么吃|能不能吃/.test(text)) {
    return "kitchen.snack";
  }
  if (/晒菜|广场|分享.*菜|发布.*作品/.test(text)) {
    return "plaza.publish";
  }
  if (/心意罐|攒心意|礼物目标|顾家|为.*攒/.test(text)) {
    return "care.jar";
  }
  if (/每日心意|签到领|今天签|签到进罐|连续陪伴/.test(text)) {
    return "care.checkin";
  }
  if (/顾家勋章|心意守护者|坚持顾家|礼物已送达|我的荣誉/.test(text)) {
    return "care.badge";
  }
  return "general.fallback";
}

export function resolveAgentForIntent(intent: AssistantIntent): AssistantAgentId {
  if (intent.startsWith("alert.")) {
    return ASSISTANT_AGENTS.alert;
  }
  if (intent.startsWith("service.")) {
    return ASSISTANT_AGENTS.service;
  }
  if (intent.startsWith("onboarding.")) {
    return ASSISTANT_AGENTS.onboarding;
  }
  if (intent.startsWith("kitchen.")) {
    return ASSISTANT_AGENTS.kitchen;
  }
  if (intent.startsWith("plaza.")) {
    return ASSISTANT_AGENTS.plaza;
  }
  return ASSISTANT_AGENTS.general;
}

export type AssistantReply = Omit<
  ChatMessage,
  "message_id" | "session_id" | "user_id" | "created_at"
>;
