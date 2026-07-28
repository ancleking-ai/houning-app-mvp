import {
  type AssistantAgentId,
  type AssistantIntent,
  type AssistantReply,
} from "./assistantRegistry.js";
import { getUserProfileSnapshot } from "./assistantTools.js";
import {
  chatCompletionText,
  getAssistantLlmTimeoutMs,
  getLlmProvider,
  getLlmProviderLabel,
  isLlmConfigured,
} from "./llmChat.js";

export interface AssistantLlmChatInput {
  userText: string;
  userId: string;
  sessionId: string;
  entry_page?: string;
  entry_context?: Record<string, unknown>;
  inputMode?: "text" | "image" | "voice";
  hasImage?: boolean;
}

export function isAssistantLlmEnabled(): boolean {
  const provider = process.env.ASSISTANT_LLM_PROVIDER?.trim().toLowerCase();
  if (provider === "mock") {
    return false;
  }
  return isLlmConfigured();
}

export function getAssistantLlmStatus(): {
  llm_configured: boolean;
  llm_provider_label: string | null;
} {
  if (!isAssistantLlmEnabled()) {
    return { llm_configured: false, llm_provider_label: null };
  }
  return {
    llm_configured: true,
    llm_provider_label: getLlmProviderLabel(),
  };
}

export function getAssistantLlmProviderKey(): "mock" | "deepseek" | "openai" {
  if (!isAssistantLlmEnabled()) {
    return "mock";
  }
  return getLlmProvider() ?? "mock";
}

function shouldSkipLlmEnhancement(input: AssistantLlmChatInput): boolean {
  const text = input.userText.trim();
  if (input.entry_context?.elder_mode === true || input.entry_context?.layout_preference === "elder") {
    if (/找店长|转人工/.test(text)) {
      return true;
    }
  }
  if (input.inputMode === "image" && input.hasImage && text === "用户发送了一张图片") {
    return true;
  }
  if (text.startsWith('{"tool"') || text.includes("price_cancel_watch")) {
    return true;
  }
  return false;
}

function findEnhanceableTextIndex(replies: AssistantReply[]): number {
  for (let i = 0; i < replies.length; i++) {
    const reply = replies[i];
    if (reply.content_type !== "text") {
      continue;
    }
    if (reply.metadata?.disclaimer === true || reply.content.startsWith("⚠️")) {
      continue;
    }
    return i;
  }
  return -1;
}

function buildMemberContext(input: AssistantLlmChatInput): string {
  const profile = getUserProfileSnapshot(input.userId);
  const lines = [
    `家庭人数：${profile.family_size} 人`,
    `健康偏好：${profile.health_preferences.length > 0 ? profile.health_preferences.join("、") : "未设置"}`,
    `家庭档案：${profile.family_profile_complete ? "已完善" : "未完善"}（${profile.family_completed_count} 位成员已填）`,
    `饮食限制摘要：${profile.constraints_summary}`,
  ];

  if (input.entry_page) {
    lines.push(`当前页面：${input.entry_page}`);
  }

  if (input.entry_context && Object.keys(input.entry_context).length > 0) {
    lines.push(`页面上下文：${JSON.stringify(input.entry_context)}`);
  }

  return lines.join("\n");
}

function buildSystemPrompt(input: {
  agent: AssistantAgentId;
  intent: AssistantIntent;
  elderMode?: boolean;
}): string {
  const elderRules = input.elderMode
    ? [
        "",
        "【老年版会员】",
        "· 对方可能是 60 岁以上长辈：用短句、一步一事、少用专业词。",
        "· 涉及保存资料/地址/下单，必须提示「请点确认按钮」，不要声称已替对方办好。",
        "· 可主动建议「找店长」或「按住说话」。",
        "· 每句商品推荐末尾加：这只是建议，不买也可以。",
        "· 不要引导转账、点外部链接或提供验证码。",
      ].join("\n")
    : "";

  return [
    `你是厚宁生活超市会员助手「小宁」（${input.agent.label}）。`,
    input.agent.prompt,
    "",
    "语气亲切、简洁，适合手机微信对话；用中文回答。",
    "",
    "硬性规则：",
    "1. 下方「参考回复」中的数字、商品名、工单状态、监控条数等事实必须保留，不得编造。",
    "2. 若参考回复提示后续有确认卡片/快捷按钮，正文不要重复罗列按钮文案，也不要假装已执行操作。",
    "3. 饮食/健康建议须保留或补充「不能替代医嘱」类提醒（若参考回复已有免责声明，正文可不再重复）。",
    "4. 不要自称 AI、大模型或 DeepSeek；不要输出 markdown 标题。",
    "5. 一般 80～350 字；列表可用「·」分隔。",
    `当前意图分类：${input.intent}`,
    elderRules,
  ].join("\n");
}

function collectReferenceText(replies: AssistantReply[]): string {
  return replies
    .filter(
      (reply) =>
        reply.content_type === "text" &&
        reply.metadata?.disclaimer !== true &&
        !reply.content.startsWith("⚠️")
    )
    .map((reply) => reply.content)
    .join("\n\n");
}

export async function enhanceAssistantRepliesWithLlm(input: {
  chat: AssistantLlmChatInput;
  intent: AssistantIntent;
  agent: AssistantAgentId;
  baseline: AssistantReply[];
  history?: { role: "user" | "assistant"; content: string }[];
}): Promise<AssistantReply[] | null> {
  if (!isAssistantLlmEnabled() || shouldSkipLlmEnhancement(input.chat)) {
    return null;
  }

  if (
    input.intent === "service.handoff" ||
    input.baseline.some((reply) => reply.content_type === "card")
  ) {
    return null;
  }

  const targetIndex = findEnhanceableTextIndex(input.baseline);
  if (targetIndex < 0) {
    return null;
  }

  const referenceText = collectReferenceText(input.baseline);
  const userPrompt = [
    "【会员档案】",
    buildMemberContext(input.chat),
    "",
    "【参考回复（事实来源，数字与状态不可改）】",
    referenceText,
    "",
    `【会员消息】${input.chat.userText.trim()}`,
    "",
    "请直接输出给会员看的回复正文（不要加「回复：」等前缀）。",
  ].join("\n");

  const content = await chatCompletionText({
    system: buildSystemPrompt({
      agent: input.agent,
      intent: input.intent,
      elderMode:
        input.chat.entry_context?.elder_mode === true ||
        input.chat.entry_context?.layout_preference === "elder",
    }),
    messages: [
      ...(input.history ?? []).slice(-6),
      { role: "user", content: userPrompt },
    ],
    timeoutMs: getAssistantLlmTimeoutMs(),
    maxTokens: 700,
    temperature: 0.8,
  });

  if (!content || content.length < 8) {
    return null;
  }

  const enhanced = [...input.baseline];
  enhanced[targetIndex] = {
    ...enhanced[targetIndex],
    content: content.slice(0, 2000),
    metadata: {
      ...enhanced[targetIndex].metadata,
      llm_enhanced: true,
    },
  };

  return enhanced;
}
