import { getProductById, searchProducts } from "./products.js";
import {
  cancelPriceWatch,
  createPriceWatch,
  isWatchType,
  listPriceWatches,
  type PriceWatch,
  type WatchType,
} from "./priceWatches.js";
import {
  cancelComplaintTicket,
  createComplaintTicket,
  getComplaintTicket,
  matchRecentPurchase,
  type ComplaintTicket,
  type ComplaintType,
  isValidComplaintType,
} from "./complaintTickets.js";
import { patchUser, getUserById, updateUserDeliveryProfile } from "./users.js";
import {
  listFamilyMembers,
  replaceFamilyMembers,
  type FamilyMemberInput,
} from "./familyMembers.js";
import type { ParsedDeliveryInfo, ParsedElderProfile } from "./elderAssistantParsing.js";
import { maskPhoneForDisplay } from "./elderAssistantParsing.js";
import {
  getFamilyProfileSnapshot,
  snackViolatesFamilyProfile,
  toolFamilyProfileGet,
  toolMealSuggest,
} from "./assistantFamilyProfile.js";
import { createPlazaPost } from "./plazaPosts.js";
import {
  type AssistantCard,
  serializeCard,
} from "./assistantCards.js";
import { matchReorderCandidates } from "./elderReorder.js";
import { getSavedProductIds, saveProductIds } from "./savedShoppingList.js";

export function toolPriceSearch(query: string) {
  const products = searchProducts(query.trim()).slice(0, 8).map((p) => ({
    product_id: p.product_id,
    product_name: p.product_name,
    price: p.price,
    is_on_sale: p.is_on_sale === 1,
  }));
  return { products };
}

export function toolPriceGet(productId: string) {
  const product = getProductById(productId);
  if (!product) {
    throw new Error(`商品 ${productId} 不存在`);
  }
  return {
    product_id: product.product_id,
    product_name: product.product_name,
    price: product.price,
    list_price: product.list_price,
    is_on_sale: product.is_on_sale === 1,
  };
}

export function toolPriceCreateWatch(input: {
  user_id: string;
  product_id: string;
  watch_type: WatchType;
  target_price?: number | null;
  chat_session_id?: string | null;
}): PriceWatch {
  if (!isWatchType(input.watch_type)) {
    throw new Error("watch_type 无效");
  }
  return createPriceWatch({
    user_id: input.user_id,
    product_id: input.product_id,
    watch_type: input.watch_type,
    target_price: input.target_price,
    chat_session_id: input.chat_session_id ?? null,
  });
}

export function toolPriceListWatches(userId: string) {
  return { watches: listPriceWatches(userId) };
}

export function toolPriceCancelWatch(watchId: string, userId: string): PriceWatch {
  return cancelPriceWatch(watchId, userId);
}

export function toolComplaintMatch(input: {
  user_id: string;
  product_id?: string | null;
  product_name?: string;
}) {
  let product_id = input.product_id ?? null;
  if (!product_id && input.product_name) {
    const matches = searchProducts(input.product_name.trim());
    product_id = matches[0]?.product_id ?? null;
  }

  const purchases = matchRecentPurchase({
    user_id: input.user_id,
    product_id,
    limit: 5,
  });

  return {
    product_id,
    product_name: product_id ? getProductById(product_id)?.product_name ?? input.product_name : input.product_name,
    purchases: purchases.map((p) => ({
      purchase_id: p.purchase_id,
      purchased_at: p.purchased_at,
      total_amount: p.total_amount,
      product_ids: p.product_ids,
    })),
  };
}

export function toolComplaintCreate(input: {
  user_id: string;
  chat_session_id: string;
  complaint_type: ComplaintType;
  description: string;
  product_id?: string | null;
  product_name: string;
  purchase_id?: string | null;
  evidence_image_urls?: string[];
}): ComplaintTicket {
  if (!isValidComplaintType(input.complaint_type)) {
    throw new Error("complaint_type 无效");
  }

  const evidence =
    input.evidence_image_urls && input.evidence_image_urls.length > 0
      ? input.evidence_image_urls
      : ["assistant://mock-evidence"];

  return createComplaintTicket({
    user_id: input.user_id,
    chat_session_id: input.chat_session_id,
    complaint_type: input.complaint_type,
    description: input.description.trim(),
    product_id: input.product_id ?? null,
    product_name: input.product_name.trim(),
    purchase_id: input.purchase_id ?? null,
    evidence_image_urls: evidence,
  });
}

export function toolComplaintGet(ticketId: string, userId: string): ComplaintTicket {
  const ticket = getComplaintTicket(ticketId, userId);
  if (!ticket) {
    throw new Error("工单不存在");
  }
  return ticket;
}

export function toolComplaintCancel(ticketId: string, userId: string): ComplaintTicket {
  return cancelComplaintTicket(ticketId, userId);
}

export function toolConfirmProfile(input: {
  user_id: string;
  family_size?: number;
  health_preferences?: string[];
}) {
  const user = patchUser(input.user_id, {
    family_size: input.family_size,
    health_preferences: input.health_preferences,
  });
  if (!user) {
    throw new Error("用户不存在");
  }
  return {
    family_size: user.family_size,
    health_preferences: user.health_preferences,
  };
}

export function buildPriceWatchConfirmCard(input: {
  product_id: string;
  product_name: string;
  watch_type: WatchType;
  target_price: number | null;
  current_price: number;
}): AssistantCard {
  const condition =
    input.watch_type === "on_sale_enter"
      ? "进入特价区"
      : input.target_price != null
        ? `≤ ¥${input.target_price.toFixed(2)}`
        : "价格变动";

  return {
    card_type: "price_watch_confirm",
    title: "确认价格提醒",
    fields: [
      { label: "商品", value: input.product_name },
      { label: "当前价", value: `¥${input.current_price.toFixed(2)}` },
      { label: "条件", value: condition },
      { label: "有效期", value: "30 天" },
    ],
    actions: [
      { id: "confirm", label: "确认监控", style: "primary" },
      { id: "cancel", label: "取消", style: "default" },
    ],
    payload: {
      product_id: input.product_id,
      watch_type: input.watch_type,
      target_price: input.target_price,
    },
  };
}

export function buildPriceAlertCard(input: {
  product_id: string;
  product_name: string;
  triggered_price: number;
  target_price?: number | null;
  watch_id?: string;
}): AssistantCard {
  return {
    card_type: "price_alert",
    title: "价格已达标",
    subtitle: input.product_name,
    fields: [
      { label: "现价", value: `¥${input.triggered_price.toFixed(2)}` },
      ...(input.target_price != null
        ? [{ label: "您的条件", value: `≤ ¥${input.target_price.toFixed(2)}` }]
        : []),
    ],
    actions: [
      { id: "add_cart", label: "加采购篮", style: "primary" },
      { id: "dismiss", label: "知道了", style: "default" },
    ],
    payload: {
      product_id: input.product_id,
      watch_id: input.watch_id,
      triggered_price: input.triggered_price,
    },
  };
}

export function buildComplaintTicketCard(ticket: ComplaintTicket): AssistantCard {
  const statusLabel: Record<string, string> = {
    submitted: "已提交",
    pending_evidence: "待补凭证",
    pending_manager: "待店长审批",
    pending_human: "待人工处理",
    approved: "已批准",
    rejected: "已驳回",
    redeemed: "已核销",
    expired: "已过期",
    cancelled: "已撤销",
    closed: "已关闭",
  };

  const fields = [
    { label: "商品", value: ticket.product_name },
    { label: "状态", value: statusLabel[ticket.status] ?? ticket.status },
    { label: "金额", value: `¥${ticket.claimed_amount_yuan.toFixed(2)}` },
  ];

  const actions: AssistantCard["actions"] = [];
  if (["pending_manager", "pending_human", "submitted", "pending_evidence"].includes(ticket.status)) {
    actions.push({ id: "cancel_ticket", label: "撤销申请", style: "danger" });
  }

  if (ticket.redeem_code?.code && ticket.redeem_code.status === "active") {
    return buildComplaintRedeemCard(ticket);
  }

  return {
    card_type: "complaint_ticket",
    title: "客诉工单",
    fields,
    actions,
    payload: {
      ticket_id: ticket.ticket_id,
      status: ticket.status,
    },
  };
}

export function buildComplaintRedeemCard(ticket: ComplaintTicket): AssistantCard {
  const code = ticket.redeem_code?.code ?? "";
  return {
    card_type: "complaint_redeem",
    title: "换货码",
    subtitle: "请 7 日内到店服务台换货",
    fields: [
      { label: "商品", value: ticket.product_name },
      { label: "换货码", value: code },
      { label: "有效期至", value: ticket.redeem_code?.expires_at?.slice(0, 10) ?? "—" },
    ],
    actions: [{ id: "dismiss", label: "我知道了", style: "primary" }],
    payload: {
      ticket_id: ticket.ticket_id,
      code,
    },
  };
}

export function buildConfirmProfileCard(input: {
  family_size: number;
  health_preferences: string[];
}): AssistantCard {
  return {
    card_type: "confirm_profile",
    title: "确认家庭信息",
    fields: [
      { label: "用餐人数", value: `${input.family_size} 人` },
      {
        label: "健康偏好",
        value: input.health_preferences.length > 0 ? input.health_preferences.join("、") : "未设置",
      },
    ],
    actions: [
      { id: "confirm", label: "确认更新", style: "primary" },
      { id: "cancel", label: "暂不修改", style: "default" },
    ],
    payload: {
      family_size: input.family_size,
      health_preferences: input.health_preferences,
    },
  };
}

export function buildConfirmElderProfileCard(input: ParsedElderProfile): AssistantCard {
  return {
    card_type: "confirm_elder_profile",
    title: "确认您的资料",
    subtitle: "60 岁+ 会员专属建档",
    fields: [
      { label: "称呼", value: input.nickname },
      { label: "年龄段", value: "60 岁+" },
      {
        label: "健康偏好",
        value: input.health_tags.length > 0 ? input.health_tags.join("、") : "未特别说明",
      },
      {
        label: "慢性病",
        value: input.chronic_conditions.join("、"),
      },
      {
        label: "食物过敏",
        value: input.food_allergies.join("、"),
      },
    ],
    actions: [
      { id: "confirm", label: "确认保存", style: "primary" },
      { id: "cancel", label: "再改改", style: "default" },
    ],
    payload: { ...input },
  };
}

export function buildConfirmDeliveryCard(input: ParsedDeliveryInfo): AssistantCard {
  return {
    card_type: "confirm_delivery",
    title: "确认送货信息",
    subtitle: "确认后将用于配送订单",
    fields: [
      { label: "收货人", value: input.contact_name },
      {
        label: "手机号",
        value: input.contact_phone ? maskPhoneForDisplay(input.contact_phone) : "待补充",
      },
      { label: "地址", value: input.delivery_address },
    ],
    actions: [
      { id: "confirm", label: "确认保存", style: "primary" },
      { id: "cancel", label: "暂不修改", style: "default" },
    ],
    payload: { ...input },
  };
}

export function toolConfirmElderProfile(input: {
  user_id: string;
  profile: ParsedElderProfile;
}) {
  const member: FamilyMemberInput = {
    nickname: input.profile.nickname,
    relation: "self",
    age_group: "60+",
    health_tags:
      input.profile.health_tags.length > 0 ? input.profile.health_tags : ["清淡"],
    taste_preferences: [],
    food_allergies: input.profile.food_allergies,
    chronic_conditions: input.profile.chronic_conditions,
    dietary_restrictions: [],
    dietary_goals: [],
    nutrition_focus: [],
    custom_notes: input.profile.custom_notes,
  };

  const existing = listFamilyMembers(input.user_id);
  const self = existing.find((item) => item.relation === "self");
  if (self) {
    member.member_id = self.member_id;
  }

  const { status, user } = replaceFamilyMembers(input.user_id, [member]);
  return {
    nickname: input.profile.nickname,
    profile_complete: status.profile_complete,
    family_size: user.family_size,
    health_preferences: status.aggregated_health_preferences,
  };
}

export function toolConfirmDelivery(input: {
  user_id: string;
  delivery: ParsedDeliveryInfo;
}) {
  const phone = input.delivery.contact_phone.replace(/\D/g, "");
  if (phone.length !== 11) {
    throw new Error("请提供 11 位手机号");
  }
  if (input.delivery.delivery_address.length < 4) {
    throw new Error("地址太短，请说详细一些");
  }

  const user = updateUserDeliveryProfile(input.user_id, {
    delivery_contact_name: input.delivery.contact_name,
    delivery_contact_phone: phone,
    delivery_address: input.delivery.delivery_address,
  });
  if (!user) {
    throw new Error("用户不存在");
  }

  return {
    contact_name: user.delivery_contact_name,
    contact_phone: user.delivery_contact_phone,
    delivery_address: user.delivery_address,
  };
}

export function cardMessage(card: AssistantCard) {
  return {
    role: "assistant" as const,
    content_type: "card" as const,
    content: serializeCard(card),
    metadata: { card_type: card.card_type },
    client_message_id: null,
  };
}

export function getUserProfileSnapshot(userId: string) {
  const user = getUserById(userId);
  if (!user) {
    throw new Error("用户不存在");
  }
  const family = getFamilyProfileSnapshot(userId);
  return {
    family_size: user.family_size,
    health_preferences: family?.health_preferences ?? user.health_preferences,
    family_profile_complete: family?.profile_complete ?? false,
    family_completed_count: family?.completed_count ?? 0,
    constraints_summary: family?.constraints_summary ?? "暂无特殊限制",
  };
}

export { toolFamilyProfileGet, toolMealSuggest };

const PLAZA_PLACEHOLDER_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

export function toolSnackAdvice(input: { user_id: string; query: string }) {
  const user = getUserById(input.user_id);
  const family = getFamilyProfileSnapshot(input.user_id);
  const prefs = family?.health_preferences ?? user?.health_preferences ?? [];
  const products = searchProducts(input.query.replace(/零食|怎么吃|能不能吃|晚上/g, "").trim() || "坚果")
    .slice(0, 3);

  const prefHint =
    prefs.length > 0 ? `结合家庭偏好（${prefs.join("、")}），` : "";

  const warnings = products
    .map((p) => snackViolatesFamilyProfile(input.user_id, p.product_name))
    .filter((item): item is string => Boolean(item));

  const productList = products.map((p) => `${p.product_name}（¥${p.price.toFixed(2)}）`);

  let message = `${prefHint}适量选择未过度加工的零食更合适，例如：${
    productList.length > 0 ? productList.join("、") : "原味坚果、酸奶、水果"
  }。注意控制份量，睡前 2 小时尽量避免大量进食。`;

  if (warnings.length > 0) {
    message += `\n\n${warnings[0]}`;
  }

  if (family && !family.profile_complete) {
    message += `\n\n完善家庭过敏/忌口档案后，我可以给您更精准的建议。`;
  }

  return {
    disclaimer:
      "以下仅为一般性饮食参考，不能替代医生或营养师建议；如有疾病或过敏请咨询专业人士。",
    suggestions: productList,
    message,
  };
}

export function toolPlazaPublishDraft(input: {
  user_id: string;
  caption: string;
  recipe_id?: string | null;
}) {
  const caption = input.caption.trim() || "今天在家做了拿手菜，分享给大家～";
  const post = createPlazaPost({
    user_id: input.user_id,
    caption,
    recipe_id: input.recipe_id ?? null,
    images: [{ image_base64: PLAZA_PLACEHOLDER_PNG, content_type: "image/png" }],
  });
  return {
    post_id: post.post_id,
    caption: post.caption,
    link_path: `/plaza/posts/${post.post_id}`,
  };
}

export function buildConfirmReorderCard(input: {
  product_id: string;
  product_name: string;
  unit_price: number;
  purchase_count?: number;
  match_reason?: string;
}): AssistantCard {
  const historyHint =
    input.purchase_count && input.purchase_count > 0
      ? `您买过 ${input.purchase_count} 次`
      : input.match_reason === "frequent"
        ? "常买推荐"
        : "厚宁在售";

  return {
    card_type: "confirm_reorder",
    title: "确认加入清单？",
    subtitle: "这只是建议，不买也可以",
    fields: [
      { label: "商品", value: input.product_name },
      { label: "单价", value: `¥${input.unit_price.toFixed(2)}` },
      { label: "来源", value: historyHint },
    ],
    actions: [
      { id: "confirm", label: "是，加入清单", style: "primary" },
      { id: "cancel", label: "不是这个", style: "default" },
    ],
    payload: {
      product_id: input.product_id,
      product_name: input.product_name,
      unit_price: input.unit_price,
    },
  };
}

export function toolReorderProduct(input: { user_id: string; query: string }) {
  return matchReorderCandidates(input.user_id, input.query, 3);
}

export function toolAddProductToCart(input: {
  user_id: string;
  product_id: string;
}): { product_id: string; product_name: string; cart_size: number } {
  const product = getProductById(input.product_id);
  if (!product) {
    throw new Error("商品不存在或已下架");
  }
  const current = getSavedProductIds(input.user_id);
  const next = current.includes(product.product_id)
    ? current
    : [...current, product.product_id];
  saveProductIds(input.user_id, next);
  return {
    product_id: product.product_id,
    product_name: product.product_name,
    cart_size: next.length,
  };
}
