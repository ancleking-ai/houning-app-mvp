import {
  getSessionById,
  logChatTool,
  updateChatMessageContent,
  updateChatMessageMetadata,
  getChatMessage,
  type ChatMessage,
} from "./chatSessions.js";
import { parseCardContent, serializeCard, type AssistantCard } from "./assistantCards.js";
import { serializeQuickReplies } from "./assistantCards.js";
import {
  buildComplaintRedeemCard,
  buildComplaintTicketCard,
  buildPriceAlertCard,
  cardMessage,
  toolComplaintCancel,
  toolComplaintCreate,
  toolConfirmProfile,
  toolConfirmElderProfile,
  toolConfirmDelivery,
  toolAddProductToCart,
  toolPriceCreateWatch,
} from "./assistantTools.js";
import { getProductById } from "./products.js";
import type { ComplaintType } from "./complaintTickets.js";
import { getFamilyConstraintHintForAssistant, getFamilyProfileSnapshot } from "./assistantFamilyProfile.js";
import { listChatSessionImageUrls } from "./assistantMedia.js";
import { buildCoverageHintClause } from "../utils/coverageHint.js";
import {
  getMergedPurchasePolicyForElder,
  productBlockedByPolicy,
} from "./caregiverPurchasePolicy.js";
import { notifyFamilyAiPurchase } from "./elderFamilySync.js";

function markActionTaken(message: ChatMessage, actionId: string): void {
  const acted = Array.isArray(message.metadata.acted_actions)
    ? (message.metadata.acted_actions as string[])
    : [];
  if (acted.includes(actionId)) {
    throw new Error("该操作已处理");
  }

  updateChatMessageMetadata(message.message_id, {
    ...message.metadata,
    acted_actions: [...acted, actionId],
  });
}

function disableCardActions(card: AssistantCard): AssistantCard {
  return {
    ...card,
    actions: card.actions.map((action) => ({ ...action, disabled: true })),
  };
}

function getActionableCardMessage(
  sessionId: string,
  userId: string,
  messageId: string
): { message: ChatMessage; card: AssistantCard } {
  const message = getChatMessage(sessionId, messageId, userId);
  if (!message) {
    throw new Error("消息不存在");
  }
  if (message.role !== "assistant" || message.content_type !== "card") {
    throw new Error("该消息不是可操作的卡片");
  }

  const card = parseCardContent(message.content);
  if (!card) {
    throw new Error("卡片内容无效");
  }

  return { message, card };
}

export function handleAssistantCardAction(input: {
  user_id: string;
  session_id: string;
  message_id: string;
  action_id: string;
}): Omit<ChatMessage, "message_id" | "session_id" | "user_id" | "created_at">[] {
  const session = getSessionById(input.session_id, input.user_id);
  if (!session) {
    throw new Error("会话不存在");
  }

  const { message, card } = getActionableCardMessage(
    input.session_id,
    input.user_id,
    input.message_id
  );

  if (card.payload.pending_confirm && card.card_type === "complaint_ticket") {
    return handleComplaintConfirmAction(input);
  }

  const action = card.actions.find((item) => item.id === input.action_id);
  if (!action) {
    throw new Error("无效的操作");
  }
  if (action.disabled) {
    throw new Error("该操作不可用");
  }

  markActionTaken(message, input.action_id);
  updateChatMessageContent(message.message_id, serializeCard(disableCardActions(card)));

  const started = Date.now();

  try {
    if (card.card_type === "price_watch_confirm") {
      if (input.action_id === "cancel") {
        logChatTool({
          session_id: input.session_id,
          message_id: message.message_id,
          tool_name: "price_create_watch",
          request_json: card.payload,
          response_json: { cancelled: true },
          status: "ok",
          duration_ms: Date.now() - started,
        });
        return [
          {
            role: "assistant",
            content_type: "text",
            content: "好的，已取消价格监控设置。",
            metadata: {},
            client_message_id: null,
          },
        ];
      }

      const watch = toolPriceCreateWatch({
        user_id: input.user_id,
        product_id: String(card.payload.product_id),
        watch_type: card.payload.watch_type as "price_lte" | "price_gte" | "on_sale_enter",
        target_price:
          card.payload.target_price != null ? Number(card.payload.target_price) : null,
        chat_session_id: input.session_id,
      });

      logChatTool({
        session_id: input.session_id,
        message_id: message.message_id,
        tool_name: "price_create_watch",
        request_json: card.payload,
        response_json: { watch_id: watch.watch_id, status: watch.status },
        status: "ok",
        duration_ms: Date.now() - started,
      });

      return [
        {
          role: "assistant",
          content_type: "text",
          content: `已为您监控「${watch.product_name}」，达标后会通知您。`,
          metadata: { watch_id: watch.watch_id },
          client_message_id: null,
        },
      ];
    }

    if (card.card_type === "confirm_profile") {
      if (input.action_id === "cancel") {
        return [
          {
            role: "assistant",
            content_type: "text",
            content: "好的，家庭信息保持不变。",
            metadata: {},
            client_message_id: null,
          },
        ];
      }

      const profile = toolConfirmProfile({
        user_id: input.user_id,
        family_size: Number(card.payload.family_size),
        health_preferences: Array.isArray(card.payload.health_preferences)
          ? (card.payload.health_preferences as string[])
          : [],
      });

      logChatTool({
        session_id: input.session_id,
        message_id: message.message_id,
        tool_name: "confirm_profile",
        request_json: card.payload,
        response_json: profile,
        status: "ok",
        duration_ms: Date.now() - started,
      });

      return [
        {
          role: "assistant",
          content_type: "text",
          content: `已更新：${profile.family_size} 人用餐${
            profile.health_preferences.length > 0
              ? `，偏好 ${profile.health_preferences.join("、")}`
              : ""
          }。`,
          metadata: {},
          client_message_id: null,
        },
      ];
    }

    if (card.card_type === "confirm_elder_profile") {
      if (input.action_id === "cancel") {
        return [
          {
            role: "assistant",
            content_type: "text",
            content: "好的，您可以再说一遍，我帮您重新整理。",
            metadata: {},
            client_message_id: null,
          },
        ];
      }

      const saved = toolConfirmElderProfile({
        user_id: input.user_id,
        profile: {
          nickname: String(card.payload.nickname ?? "我"),
          health_tags: Array.isArray(card.payload.health_tags)
            ? (card.payload.health_tags as string[])
            : [],
          chronic_conditions: Array.isArray(card.payload.chronic_conditions)
            ? (card.payload.chronic_conditions as string[])
            : [],
          food_allergies: Array.isArray(card.payload.food_allergies)
            ? (card.payload.food_allergies as string[])
            : [],
          custom_notes: String(card.payload.custom_notes ?? ""),
        },
      });

      logChatTool({
        session_id: input.session_id,
        message_id: message.message_id,
        tool_name: "confirm_elder_profile",
        request_json: card.payload,
        response_json: saved,
        status: "ok",
        duration_ms: Date.now() - started,
      });

      return [
        {
          role: "assistant",
          content_type: "text",
          content: `已保存 ${saved.nickname} 的资料。以后推荐菜和购物建议会更贴合您的口味和健康需要。`,
          metadata: { profile_complete: saved.profile_complete },
          client_message_id: null,
        },
      ];
    }

    if (card.card_type === "confirm_delivery") {
      if (input.action_id === "cancel") {
        return [
          {
            role: "assistant",
            content_type: "text",
            content: "好的，地址未改动。需要时再告诉我就行。",
            metadata: {},
            client_message_id: null,
          },
        ];
      }

      const saved = toolConfirmDelivery({
        user_id: input.user_id,
        delivery: {
          contact_name: String(card.payload.contact_name ?? ""),
          contact_phone: String(card.payload.contact_phone ?? ""),
          delivery_address: String(card.payload.delivery_address ?? ""),
        },
      });

      logChatTool({
        session_id: input.session_id,
        message_id: message.message_id,
        tool_name: "confirm_delivery",
        request_json: card.payload,
        response_json: saved,
        status: "ok",
        duration_ms: Date.now() - started,
      });

      return [
        {
          role: "assistant",
          content_type: "text",
          content: `送货信息已保存：${saved.contact_name}，${saved.delivery_address}。下次下单会自动填好。`,
          metadata: { navigate: "/checkout" },
          client_message_id: null,
        },
      ];
    }

    if (card.card_type === "confirm_reorder") {
      if (input.action_id === "cancel") {
        return [
          {
            role: "assistant",
            content_type: "text",
            content: "好的，没有加入。您可以说出商品名，或再说「买上次的大米」。这只是建议，不买也可以。",
            metadata: {},
            client_message_id: null,
          },
        ];
      }

      const product = getProductById(String(card.payload.product_id));
      const policyBlock = product
        ? productBlockedByPolicy(product, getMergedPurchasePolicyForElder(input.user_id))
        : null;
      if (policyBlock) {
        logChatTool({
          session_id: input.session_id,
          message_id: message.message_id,
          tool_name: "confirm_reorder",
          request_json: card.payload,
          response_json: { blocked: true, reason: policyBlock },
          status: "ok",
          duration_ms: Date.now() - started,
        });
        return [
          {
            role: "assistant",
            content_type: "text",
            content: `${policyBlock}。这只是建议，不买也可以。可以说别的常买，或让家人帮您改限制。`,
            metadata: {},
            client_message_id: null,
          },
        ];
      }

      const added = toolAddProductToCart({
        user_id: input.user_id,
        product_id: String(card.payload.product_id),
      });

      notifyFamilyAiPurchase({
        elder_user_id: input.user_id,
        product_names: [added.product_name],
        source: "assistant",
      });

      logChatTool({
        session_id: input.session_id,
        message_id: message.message_id,
        tool_name: "confirm_reorder",
        request_json: card.payload,
        response_json: added,
        status: "ok",
        duration_ms: Date.now() - started,
      });

      return [
        {
          role: "assistant",
          content_type: "text",
          content: `已经帮您把「${added.product_name}」加入清单了，现在共 ${added.cart_size} 件。需要的话可以说「去结算」。`,
          metadata: { navigate: "/cart", product_id: added.product_id },
          client_message_id: null,
        },
        {
          role: "assistant",
          content_type: "quick_replies",
          content: serializeQuickReplies([
            { id: "ro-cart", label: "去清单结算", action: "open_url", value: "/cart" },
            { id: "ro-more", label: "再买一件", action: "send_text", value: "我要买常买的" },
          ]),
          metadata: {},
          client_message_id: null,
        },
      ];
    }

    if (card.card_type === "complaint_ticket" && input.action_id === "cancel_ticket") {
      const ticket = toolComplaintCancel(String(card.payload.ticket_id), input.user_id);
      logChatTool({
        session_id: input.session_id,
        message_id: message.message_id,
        tool_name: "complaint_cancel",
        request_json: { ticket_id: ticket.ticket_id },
        response_json: { status: ticket.status },
        status: "ok",
        duration_ms: Date.now() - started,
      });
      return [
        {
          role: "assistant",
          content_type: "text",
          content: "客诉申请已撤销。",
          metadata: { ticket_id: ticket.ticket_id },
          client_message_id: null,
        },
      ];
    }

    if (card.card_type === "complaint_redeem" || card.card_type === "price_alert") {
      if (input.action_id === "dismiss") {
        return [
          {
            role: "assistant",
            content_type: "text",
            content: "好的，有需要随时找我。",
            metadata: {},
            client_message_id: null,
          },
        ];
      }

      if (card.card_type === "price_alert" && input.action_id === "add_cart") {
        const product = getProductById(String(card.payload.product_id));
        return [
          {
            role: "assistant",
            content_type: "text",
            content: product
              ? `已将「${product.product_name}」加入采购考虑，您可在首页采购篮查看。`
              : "请前往首页将商品加入采购篮。",
            metadata: {
              navigate: "/cart",
              product_id: card.payload.product_id,
            },
            client_message_id: null,
          },
        ];
      }
    }

    throw new Error("暂不支持该卡片操作");
  } catch (err) {
    logChatTool({
      session_id: input.session_id,
      message_id: message.message_id,
      tool_name: card.card_type,
      request_json: { action_id: input.action_id, payload: card.payload },
      response_json: { error: err instanceof Error ? err.message : "操作失败" },
      status: "error",
      duration_ms: Date.now() - started,
    });
    throw err;
  }
}

export function buildComplaintConfirmCard(input: {
  product_id: string | null;
  product_name: string;
  complaint_type: string;
  description: string;
  purchase_id?: string | null;
}): AssistantCard {
  return {
    card_type: "complaint_ticket",
    title: "确认提交客诉",
    fields: [
      { label: "商品", value: input.product_name },
      { label: "问题", value: input.description.slice(0, 40) },
      { label: "类型", value: input.complaint_type },
    ],
    actions: [
      { id: "confirm", label: "提交工单", style: "primary" },
      { id: "cancel", label: "取消", style: "default" },
    ],
    payload: {
      product_id: input.product_id,
      product_name: input.product_name,
      complaint_type: input.complaint_type,
      description: input.description,
      purchase_id: input.purchase_id ?? null,
      pending_confirm: true,
    },
  };
}

export function handleComplaintConfirmAction(input: {
  user_id: string;
  session_id: string;
  message_id: string;
  action_id: string;
}): Omit<ChatMessage, "message_id" | "session_id" | "user_id" | "created_at">[] {
  const { message, card } = getActionableCardMessage(
    input.session_id,
    input.user_id,
    input.message_id
  );

  if (!card.payload.pending_confirm) {
    throw new Error("不是客诉确认卡片");
  }

  markActionTaken(message, input.action_id);
  updateChatMessageContent(message.message_id, serializeCard(disableCardActions(card)));

  if (input.action_id === "cancel") {
    return [
      {
        role: "assistant",
        content_type: "text",
        content: "已取消客诉提交。",
        metadata: {},
        client_message_id: null,
      },
    ];
  }

  const ticket = toolComplaintCreate({
    user_id: input.user_id,
    chat_session_id: input.session_id,
    complaint_type: card.payload.complaint_type as ComplaintType,
    description: String(card.payload.description),
    product_id: card.payload.product_id ? String(card.payload.product_id) : null,
    product_name: String(card.payload.product_name),
    purchase_id: card.payload.purchase_id ? String(card.payload.purchase_id) : null,
    evidence_image_urls: listChatSessionImageUrls(input.session_id, input.user_id),
  });

  logChatTool({
    session_id: input.session_id,
    message_id: message.message_id,
    tool_name: "complaint_create",
    request_json: card.payload,
    response_json: { ticket_id: ticket.ticket_id, status: ticket.status },
    status: "ok",
  });

  const replies: Omit<ChatMessage, "message_id" | "session_id" | "user_id" | "created_at">[] = [
    {
      role: "assistant",
      content_type: "text",
      content:
        ticket.status === "approved"
          ? "工单已自动处理，换货码如下："
          : ticket.status === "pending_manager"
            ? "工单已提交，需店长审批，预计 24 小时内处理。"
            : "工单已提交，我们会尽快处理。",
      metadata: { ticket_id: ticket.ticket_id },
      client_message_id: null,
    },
    cardMessage(
      ticket.redeem_code?.code
        ? buildComplaintRedeemCard(ticket)
        : buildComplaintTicketCard(ticket)
    ),
  ];

  return replies;
}

export function buildOpenedPostPurchaseMessages(input: {
  user_id?: string;
  recipe_id: string;
  recipe_name: string;
  match_count?: number;
  product_count?: number;
  coverage_ratio?: number;
  main_match_count?: number;
  main_total?: number;
  missing_count?: number;
  missing_on_sale?: number;
}) {
  const coverageHint = buildCoverageHintClause(input);
  const matchHint = coverageHint
    ? `${coverageHint}。`
    : input.match_count != null && input.match_count > 0
      ? `有 ${input.match_count} 样刚买的食材能用上。`
      : "";
  const productHint =
    input.product_count != null && input.product_count > 0
      ? `根据您刚买的 ${input.product_count} 样商品，`
      : "";

  const familyHint = input.user_id
    ? getFamilyConstraintHintForAssistant(input.user_id)
    : "";

  let profileNudge = "";
  if (input.user_id) {
    const snapshot = getFamilyProfileSnapshot(input.user_id);
    if (snapshot && !snapshot.profile_complete) {
      profileNudge = `完善家庭过敏/忌口档案后，推荐会更合全家口味，还可领 ¥5 券（${snapshot.completed_count}/${snapshot.family_size}）。`;
    }
  }

  const quickReplies = [
    {
      id: "pp-view",
      label: "查看做法",
      action: "open_url" as const,
      value: `/recipes/${input.recipe_id}`,
    },
    {
      id: "pp-more",
      label: "再看看别的",
      action: "open_url" as const,
      value: "/recommendations",
    },
    { id: "pp-later", label: "稍后做", action: "dismiss" as const },
  ];

  if (profileNudge) {
    quickReplies.splice(2, 0, {
      id: "pp-family",
      label: "完善家庭档案",
      action: "open_url" as const,
      value: "/settings/family-members",
    });
  }

  return [
    {
      role: "assistant" as const,
      content_type: "text" as const,
      content: `采购完成啦！${productHint}首推「${input.recipe_name}」。${matchHint}${familyHint ? familyHint + " " : ""}${profileNudge}需要我带您看做法吗？`,
      metadata: { recipe_id: input.recipe_id, intent: "recipe.post_purchase" },
      client_message_id: null,
    },
    {
      role: "assistant" as const,
      content_type: "quick_replies" as const,
      content: serializeQuickReplies(quickReplies),
      metadata: { recipe_id: input.recipe_id },
      client_message_id: null,
    },
  ];
}

export function buildOpenedPriceAlertMessages(input: {
  product_id: string;
  product_name: string;
  triggered_price: number;
  target_price?: number | null;
  watch_id?: string;
}) {
  return [
    {
      role: "assistant" as const,
      content_type: "text" as const,
      content: `您监控的「${input.product_name}」已降至 ¥${input.triggered_price.toFixed(2)}。`,
      metadata: { watch_id: input.watch_id },
      client_message_id: null,
    },
    cardMessage(
      buildPriceAlertCard({
        product_id: input.product_id,
        product_name: input.product_name,
        triggered_price: input.triggered_price,
        target_price: input.target_price,
        watch_id: input.watch_id,
      })
    ),
  ];
}
