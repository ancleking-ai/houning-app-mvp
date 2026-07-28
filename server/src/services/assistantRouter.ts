import { generateMockAssistantReply } from "./assistantMock.js";

import {

  classifyAssistantIntent,

  resolveAgentForIntent,

  type AssistantIntent,

  type AssistantReply,

} from "./assistantRegistry.js";

import {

  enhanceAssistantRepliesWithLlm,

  getAssistantLlmProviderKey,

  getAssistantLlmStatus,

  isAssistantLlmEnabled,

} from "./assistantLlm.js";

import { getLlmProviderLabel } from "./llmChat.js";



export function getAssistantLlmProvider(): "mock" | "openai" | "deepseek" {

  return getAssistantLlmProviderKey();

}



export { getAssistantLlmStatus, isAssistantLlmEnabled };



export function isAssistantStreamingEnabled(): boolean {

  return process.env.ASSISTANT_STREAMING === "true";

}



export interface GenerateAssistantReplyInput {

  userText: string;

  userId: string;

  sessionId: string;

  entry_page?: string;

  entry_context?: Record<string, unknown>;

  intent?: AssistantIntent;

  inputMode?: "text" | "image" | "voice";

  hasImage?: boolean;

}



export interface RoutedAssistantReply {

  intent: AssistantIntent;

  agent_id: string;

  agent_label: string;

  llm_provider: "mock" | "openai" | "deepseek";

  llm_used: boolean;

  llm_provider_label: string | null;

  replies: AssistantReply[];

}



function buildBaselineReplies(

  input: GenerateAssistantReplyInput,

  intent: AssistantIntent,

  llm_provider: "mock" | "openai" | "deepseek"

): AssistantReply[] {

  const agent = resolveAgentForIntent(intent);

  return generateMockAssistantReply({

    userText: input.userText,

    userId: input.userId,

    sessionId: input.sessionId,

    entry_page: input.entry_page,

    entry_context: input.entry_context,

    intent,

    inputMode: input.inputMode,

    hasImage: input.hasImage,

  }).map((reply) => ({

    ...reply,

    metadata: {

      ...reply.metadata,

      intent,

      agent_id: agent.id,

      llm_provider,

    },

  }));

}



export async function generateAssistantReply(

  input: GenerateAssistantReplyInput,

  history?: { role: "user" | "assistant"; content: string }[]

): Promise<RoutedAssistantReply> {

  const intent = input.intent ?? classifyAssistantIntent(input.userText);

  const agent = resolveAgentForIntent(intent);

  const llm_provider = getAssistantLlmProviderKey();

  const baseline = buildBaselineReplies(input, intent, llm_provider);



  let replies = baseline;

  let llm_used = false;

  let llm_provider_label: string | null = null;



  if (isAssistantLlmEnabled()) {

    llm_provider_label = getLlmProviderLabel();

    const enhanced = await enhanceAssistantRepliesWithLlm({

      chat: input,

      intent,

      agent,

      baseline,

      history,

    });

    if (enhanced) {

      replies = enhanced;

      llm_used = true;

    }

  }



  return {

    intent,

    agent_id: agent.id,

    agent_label: agent.label,

    llm_provider,

    llm_used,

    llm_provider_label,

    replies,

  };

}



export function flattenReplyText(replies: AssistantReply[]): string {

  return replies

    .filter((reply) => reply.content_type === "text")

    .map((reply) => reply.content)

    .join("\n\n");

}



export async function sleep(ms: number): Promise<void> {

  await new Promise((resolve) => setTimeout(resolve, ms));

}



export async function* streamReplyText(text: string): AsyncGenerator<string> {

  const chunkSize = Math.max(2, Math.floor(text.length / 12));

  for (let i = 0; i < text.length; i += chunkSize) {

    yield text.slice(i, i + chunkSize);

    await sleep(40);

  }

}

