import type {
  AdminAgentChatInput,
  AdminAgentChatReply,
  AdminAgentDefinition,
} from "./adminAgentTeam.js";
import { ADMIN_AGENT_TEAM, getAdminPageContext } from "./adminAgentTeam.js";
import {
  chatCompletionText,
  getAdminAgentLlmTimeoutMs,
  getLlmProviderLabel,
  isLlmConfigured,
} from "./llmChat.js";

function agentById(agentId: string): AdminAgentDefinition {
  return ADMIN_AGENT_TEAM.find((item) => item.id === agentId) ?? ADMIN_AGENT_TEAM[0];
}

function buildSystemPrompt(input: {
  agent: AdminAgentDefinition;
  entryPage?: string;
}): string {
  const pageCtx = getAdminPageContext(input.entryPage);
  const pageLine = pageCtx.label
    ? `店长当前在「${pageCtx.label}」页面，回答可结合该模块给出可执行建议。`
    : "店长可能在店长台任意页面，回答应通用且可执行。";

  return [
    `你是厚宁生活超市试点门店店长台的「${input.agent.label}」（${input.agent.role}）。`,
    "你的职责是用中文帮助店长快速决策，语气专业、简洁、务实，适合手机端阅读。",
    pageLine,
    "",
    "硬性规则：",
    "1. 下方「参考要点」中的数字、状态、工单信息必须原样保留，不得编造或改动。",
    "2. 可重新组织语言、补充简短行动建议，但不要写成长篇报告。",
    "3. 优先用短段落或「·」列表；一般 150～400 字即可。",
    "4. 不要自称 AI、大模型或 DeepSeek；不要重复用户原话。",
    "5. 若参考要点已足够回答问题，直接基于它作答；信息不足时说明可去哪个后台模块查看。",
  ].join("\n");
}

function buildUserPrompt(input: {
  message: string;
  baseline: AdminAgentChatReply;
}): string {
  return [
    "【参考要点（事实来源，数字不可改）】",
    input.baseline.content,
    "",
    `【店长问题】${input.message}`,
    "",
    "请直接给出给店长的回复正文（不要加「回复：」等前缀）。",
  ].join("\n");
}

export function getAdminAgentLlmStatus(): {
  configured: boolean;
  provider_label: string | null;
} {
  return {
    configured: isLlmConfigured(),
    provider_label: getLlmProviderLabel(),
  };
}

export async function enhanceAdminAgentReplyWithLlm(input: {
  chat: AdminAgentChatInput;
  baseline: AdminAgentChatReply;
}): Promise<string | null> {
  if (!isLlmConfigured()) {
    return null;
  }

  const agent = agentById(input.baseline.agent_id);
  const history = (input.chat.history ?? []).slice(-6);

  const content = await chatCompletionText({
    system: buildSystemPrompt({ agent, entryPage: input.chat.entry_page }),
    messages: [
      ...history,
      {
        role: "user",
        content: buildUserPrompt({
          message: input.chat.message,
          baseline: input.baseline,
        }),
      },
    ],
    timeoutMs: getAdminAgentLlmTimeoutMs(),
    maxTokens: 800,
    temperature: 0.7,
  });

  if (!content || content.length < 20) {
    return null;
  }

  return content.slice(0, 2000);
}
