import { Router } from "express";
import {
  appendChatMessage,
  archiveChatSession,
  createChatSession,
  findMessageByClientId,
  generateMessageId,
  getAssistantStatus,
  getSessionById,
  getSessionHandoffStatus,
  isSessionHandoffActive,
  listChatMessages,
  listChatSessions,
  openAssistantSession,
  resumeChatSession,
  softDeleteChatSession,
} from "../services/chatSessions.js";
import { handleQuickReplyInvoke } from "../services/assistantMock.js";
import { handleAssistantCardAction, buildOpenedPostPurchaseMessages, buildOpenedPriceAlertMessages } from "../services/assistantActions.js";
import { getProductById } from "../services/products.js";
import { getComplaintTicket } from "../services/complaintTickets.js";
import { buildComplaintRedeemCard, buildComplaintTicketCard, cardMessage } from "../services/assistantTools.js";
import { getUserById } from "../services/users.js";
import {
  flattenReplyText,
  generateAssistantReply,
  getAssistantLlmStatus,
  isAssistantStreamingEnabled,
  streamReplyText,
} from "../services/assistantRouter.js";
import type { AssistantReply } from "../services/assistantRegistry.js";
import {
  isAssistantEnabled,
  requireWechatUser,
} from "../middleware/assistantAuth.js";
import {
  parseImageUploadPayload,
  parseVoiceMessageContent,
  persistChatImageMessage,
  resolveUserMessageForReply,
} from "../services/assistantMedia.js";

const router = Router();

type UserContentType = "text" | "image" | "voice";

function normalizeContentType(value: unknown): UserContentType {
  if (value === "image" || value === "voice") {
    return value;
  }
  return "text";
}

function prepareUserMessageContent(input: {
  session_id: string;
  content_type: UserContentType;
  content: string;
}): { content: string; message_id?: string; metadata: Record<string, unknown> } {
  if (input.content_type === "image") {
    const message_id = generateMessageId();
    const upload = parseImageUploadPayload(input.content);
    return {
      message_id,
      content: persistChatImageMessage({
        session_id: input.session_id,
        message_id,
        upload,
      }),
      metadata: { input_mode: "image" },
    };
  }

  if (input.content_type === "voice") {
    const voice = parseVoiceMessageContent(input.content);
    return {
      content: JSON.stringify(voice),
      metadata: { input_mode: "voice" },
    };
  }

  return {
    content: input.content.trim(),
    metadata: {},
  };
}

router.use((req, res, next) => {
  if (!isAssistantEnabled()) {
    res.status(503).json({ error: "小宁助手暂未开放" });
    return;
  }
  next();
});

router.use(requireWechatUser);

function appendAssistantReplies(input: {
  session_id: string;
  user_id: string;
  replies: AssistantReply[];
}) {
  return input.replies.map((reply) =>
    appendChatMessage({
      session_id: input.session_id,
      user_id: input.user_id,
      role: reply.role,
      content_type: reply.content_type,
      content: reply.content,
      metadata: reply.metadata,
    })
  );
}

router.get("/status", (req, res) => {
  res.json({
    ...getAssistantStatus(req.authUserId!),
    ...getAssistantLlmStatus(),
  });
});

router.post("/open", (req, res) => {
  const { entry_page, entry_context } = req.body ?? {};
  const parsedContext =
    entry_context && typeof entry_context === "object" && !Array.isArray(entry_context)
      ? (entry_context as Record<string, unknown>)
      : undefined;

  const { session, resumed } = openAssistantSession({
    user_id: req.authUserId!,
    entry_page: typeof entry_page === "string" ? entry_page : undefined,
    entry_context: parsedContext,
  });

  const messages = listChatMessages(session.session_id, req.authUserId!, {
    limit: 50,
  });

  const notifyContext = parsedContext?.assistant_notify as Record<string, unknown> | undefined;
  let extraMessages = messages;

  if (
    notifyContext &&
    typeof notifyContext.product_id === "string" &&
    notifyContext.triggered_price != null
  ) {
    const product = getProductById(notifyContext.product_id);
    if (product) {
      const replies = buildOpenedPriceAlertMessages({
        product_id: product.product_id,
        product_name: product.product_name,
        triggered_price: Number(notifyContext.triggered_price),
        target_price:
          notifyContext.target_price != null ? Number(notifyContext.target_price) : null,
        watch_id:
          typeof notifyContext.watch_id === "string" ? notifyContext.watch_id : undefined,
      });
      extraMessages = [
        ...messages,
        ...replies.map((reply) =>
          appendChatMessage({
            session_id: session.session_id,
            user_id: req.authUserId!,
            role: reply.role,
            content_type: reply.content_type,
            content: reply.content,
            metadata: reply.metadata,
          })
        ),
      ];
    }
  } else if (
    notifyContext?.type === "post_purchase" &&
    typeof notifyContext.recipe_id === "string" &&
    typeof notifyContext.recipe_name === "string"
  ) {
    const replies = buildOpenedPostPurchaseMessages({
      user_id: req.authUserId!,
      recipe_id: notifyContext.recipe_id,
      recipe_name: notifyContext.recipe_name,
      match_count:
        notifyContext.match_count != null ? Number(notifyContext.match_count) : undefined,
      product_count:
        notifyContext.product_count != null ? Number(notifyContext.product_count) : undefined,
      coverage_ratio:
        notifyContext.coverage_ratio != null
          ? Number(notifyContext.coverage_ratio)
          : undefined,
      main_match_count:
        notifyContext.main_match_count != null
          ? Number(notifyContext.main_match_count)
          : undefined,
      main_total:
        notifyContext.main_total != null ? Number(notifyContext.main_total) : undefined,
      missing_count:
        notifyContext.missing_count != null ? Number(notifyContext.missing_count) : undefined,
      missing_on_sale:
        notifyContext.missing_on_sale != null
          ? Number(notifyContext.missing_on_sale)
          : undefined,
    });
    extraMessages = [
      ...messages,
      ...replies.map((reply) =>
        appendChatMessage({
          session_id: session.session_id,
          user_id: req.authUserId!,
          role: reply.role,
          content_type: reply.content_type,
          content: reply.content,
          metadata: reply.metadata,
        })
      ),
    ];
  } else if (notifyContext && typeof notifyContext.ticket_id === "string") {
    const ticket = getComplaintTicket(notifyContext.ticket_id, req.authUserId!);
    if (ticket) {
      const card = ticket.redeem_code?.code
        ? buildComplaintRedeemCard(ticket)
        : buildComplaintTicketCard(ticket);
      extraMessages = [
        ...messages,
        appendChatMessage({
          session_id: session.session_id,
          user_id: req.authUserId!,
          role: "assistant",
          content_type: "text",
          content: `关于「${ticket.product_name}」的客诉进度：`,
          metadata: { ticket_id: ticket.ticket_id },
        }),
        appendChatMessage({
          session_id: session.session_id,
          user_id: req.authUserId!,
          role: cardMessage(card).role,
          content_type: cardMessage(card).content_type,
          content: cardMessage(card).content,
          metadata: cardMessage(card).metadata,
        }),
      ];
    }
  }

  res.json({
    session,
    messages: extraMessages,
    resumed,
    unread_count: 0,
  });
});

router.get("/sessions", (req, res) => {
  const status =
    typeof req.query.status === "string" ? req.query.status : undefined;
  const limit = Math.min(Number(req.query.limit) || 20, 50);

  if (
    status &&
    status !== "active" &&
    status !== "archived" &&
    status !== "deleted"
  ) {
    res.status(400).json({ error: "status 无效" });
    return;
  }

  res.json({
    sessions: listChatSessions(
      req.authUserId!,
      status as "active" | "archived" | "deleted" | undefined,
      limit
    ),
  });
});

router.get("/sessions/:sessionId", (req, res) => {
  const session = getSessionById(req.params.sessionId, req.authUserId!);
  if (!session) {
    res.status(404).json({ error: "会话不存在" });
    return;
  }
  res.json({ session });
});

router.post("/sessions/:sessionId/resume", (req, res) => {
  try {
    const session = resumeChatSession(req.params.sessionId, req.authUserId!);
    const messages = listChatMessages(session.session_id, req.authUserId!, {
      limit: 50,
    });
    res.json({ session, messages });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "恢复会话失败",
    });
  }
});

router.get("/sessions/:sessionId/messages", (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, 100);
  const before = typeof req.query.before === "string" ? req.query.before : undefined;

  try {
    const messages = listChatMessages(req.params.sessionId, req.authUserId!, {
      limit,
      before,
    });
    res.json({ messages });
  } catch (err) {
    res.status(404).json({
      error: err instanceof Error ? err.message : "会话不存在",
    });
  }
});

router.post("/sessions", (req, res) => {
  const { entry_page, entry_context } = req.body ?? {};

  const session = createChatSession({
    user_id: req.authUserId!,
    entry_page: typeof entry_page === "string" ? entry_page : "/",
    entry_context:
      entry_context && typeof entry_context === "object" && !Array.isArray(entry_context)
        ? (entry_context as Record<string, unknown>)
        : {},
  });

  res.status(201).json({ session, messages: [] });
});

router.post("/sessions/:sessionId/archive", (req, res) => {
  try {
    const session = archiveChatSession(req.params.sessionId, req.authUserId!);
    res.json({ session });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "归档失败",
    });
  }
});

router.delete("/sessions/:sessionId", (req, res) => {
  try {
    softDeleteChatSession(req.params.sessionId, req.authUserId!);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "删除失败",
    });
  }
});

router.post("/sessions/:sessionId/messages", async (req, res) => {
  const { content, content_type, client_message_id, entry_context } = req.body ?? {};
  const useStream =
    isAssistantStreamingEnabled() &&
    (req.query.stream === "true" || req.headers.accept === "text/event-stream");
  const userContentType = normalizeContentType(content_type);

  if (typeof content !== "string" || !content.trim()) {
    res.status(400).json({ error: "content 必填" });
    return;
  }

  if (userContentType === "text" && content.length > 2000) {
    res.status(400).json({ error: "消息过长（最多 2000 字）" });
    return;
  }

  const session = getSessionById(req.params.sessionId, req.authUserId!);
  if (!session) {
    res.status(404).json({ error: "会话不存在" });
    return;
  }

  if (typeof client_message_id === "string" && client_message_id) {
    const existing = findMessageByClientId(session.session_id, client_message_id);
    if (existing) {
      const laterMessages = listChatMessages(session.session_id, req.authUserId!, {
        limit: 20,
      });
      const assistantAfter = laterMessages.filter(
        (m) =>
          m.role === "assistant" &&
          new Date(m.created_at).getTime() >= new Date(existing.created_at).getTime()
      );
      res.json({
        user_message: existing,
        assistant_messages: assistantAfter,
        session: getSessionById(session.session_id, req.authUserId!),
        deduplicated: true,
      });
      return;
    }
  }

  const mergedContext = {
    ...session.entry_context,
    ...(entry_context && typeof entry_context === "object" && !Array.isArray(entry_context)
      ? (entry_context as Record<string, unknown>)
      : {}),
  };
  const memberUser = getUserById(req.authUserId!);
  if (memberUser?.layout_preference === "elder") {
    mergedContext.elder_mode = true;
    mergedContext.layout_preference = "elder";
  }

  let prepared: ReturnType<typeof prepareUserMessageContent>;
  try {
    prepared = prepareUserMessageContent({
      session_id: session.session_id,
      content_type: userContentType,
      content,
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "消息格式无效",
    });
    return;
  }

  const user_message = appendChatMessage({
    session_id: session.session_id,
    user_id: req.authUserId!,
    role: "user",
    content_type: userContentType,
    content: prepared.content,
    metadata: prepared.metadata,
    message_id: prepared.message_id,
    client_message_id:
      typeof client_message_id === "string" ? client_message_id : null,
  });

  const resolved = resolveUserMessageForReply({
    content_type: userContentType,
    content: prepared.content,
  });

  const handoffStatus = getSessionHandoffStatus(session.session_id);
  if (isSessionHandoffActive(session.session_id)) {
    let assistant_messages: ReturnType<typeof appendChatMessage>[] = [];
    if (handoffStatus === "pending") {
      assistant_messages = appendAssistantReplies({
        session_id: session.session_id,
        user_id: req.authUserId!,
        replies: [
          {
            role: "assistant",
            content_type: "text",
            content:
              "您的消息已转达店长，请稍候。营业时间内我们会尽快回复；如有紧急问题可到店服务台。",
            metadata: { handoff_pending: true },
            client_message_id: null,
          },
        ],
      });
    }

    const payload = {
      user_message,
      assistant_messages,
      session: getSessionById(session.session_id, req.authUserId!)!,
      handoff: true,
    };
    if (useStream) {
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.write(`event: user_message\ndata: ${JSON.stringify(user_message)}\n\n`);
      res.write(`event: done\ndata: ${JSON.stringify(payload)}\n\n`);
      res.end();
      return;
    }
    res.json(payload);
    return;
  }

  const history = listChatMessages(session.session_id, req.authUserId!, { limit: 12 })
    .filter((item) => item.content_type === "text" && item.role !== "system")
    .slice(-8)
    .map((item) => ({
      role: item.role as "user" | "assistant",
      content: item.content.slice(0, 1500),
    }));

  const routed = await generateAssistantReply(
    {
      userText: resolved.effectiveText,
      userId: req.authUserId!,
      sessionId: session.session_id,
      entry_page: session.entry_page,
      entry_context: mergedContext,
      inputMode: resolved.inputMode,
      hasImage: resolved.hasImage,
    },
    history
  );

  if (useStream) {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.write(`event: user_message\ndata: ${JSON.stringify(user_message)}\n\n`);
    res.write(
      `event: meta\ndata: ${JSON.stringify({
        intent: routed.intent,
        agent_id: routed.agent_id,
        agent_label: routed.agent_label,
        llm_used: routed.llm_used,
        llm_provider_label: routed.llm_provider_label,
      })}\n\n`
    );

    const streamText = flattenReplyText(routed.replies);
    for await (const chunk of streamReplyText(streamText)) {
      res.write(`event: chunk\ndata: ${JSON.stringify({ text: chunk })}\n\n`);
    }

    const assistant_messages = appendAssistantReplies({
      session_id: session.session_id,
      user_id: req.authUserId!,
      replies: routed.replies,
    });

    const payload = {
      user_message,
      assistant_messages,
      session: getSessionById(session.session_id, req.authUserId!)!,
      routed: {
        intent: routed.intent,
        agent_id: routed.agent_id,
        agent_label: routed.agent_label,
        llm_used: routed.llm_used,
        llm_provider_label: routed.llm_provider_label,
      },
    };
    res.write(`event: done\ndata: ${JSON.stringify(payload)}\n\n`);
    res.end();
    return;
  }

  const assistant_messages = appendAssistantReplies({
    session_id: session.session_id,
    user_id: req.authUserId!,
    replies: routed.replies,
  });

  res.json({
    user_message,
    assistant_messages,
    session: getSessionById(session.session_id, req.authUserId!),
    routed: {
      intent: routed.intent,
      agent_id: routed.agent_id,
      agent_label: routed.agent_label,
      llm_used: routed.llm_used,
      llm_provider_label: routed.llm_provider_label,
    },
  });
});

router.post("/sessions/:sessionId/actions", (req, res) => {
  const { message_id, action_id } = req.body ?? {};

  if (typeof message_id !== "string" || !message_id.trim()) {
    res.status(400).json({ error: "message_id 必填" });
    return;
  }
  if (typeof action_id !== "string" || !action_id.trim()) {
    res.status(400).json({ error: "action_id 必填" });
    return;
  }

  const session = getSessionById(req.params.sessionId, req.authUserId!);
  if (!session) {
    res.status(404).json({ error: "会话不存在" });
    return;
  }

  try {
    const replies = handleAssistantCardAction({
      user_id: req.authUserId!,
      session_id: session.session_id,
      message_id: message_id.trim(),
      action_id: action_id.trim(),
    });

    const assistant_messages = appendAssistantReplies({
      session_id: session.session_id,
      user_id: req.authUserId!,
      replies,
    });

    res.json({
      assistant_messages,
      session: getSessionById(session.session_id, req.authUserId!),
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "操作失败",
    });
  }
});

router.post("/sessions/:sessionId/quick-replies", (req, res) => {
  const { value } = req.body ?? {};
  if (typeof value !== "string" || !value.trim()) {
    res.status(400).json({ error: "value 必填" });
    return;
  }

  const session = getSessionById(req.params.sessionId, req.authUserId!);
  if (!session) {
    res.status(404).json({ error: "会话不存在" });
    return;
  }

  const replies = handleQuickReplyInvoke(req.authUserId!, session.session_id, value.trim());
  if (!replies) {
    res.status(400).json({ error: "无效的快捷操作" });
    return;
  }

  const assistant_messages = appendAssistantReplies({
    session_id: session.session_id,
    user_id: req.authUserId!,
    replies,
  });

  res.json({
    assistant_messages,
    session: getSessionById(session.session_id, req.authUserId!),
  });
});

export default router;
