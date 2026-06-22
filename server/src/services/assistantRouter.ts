import { generateMockAssistantReply } from "./assistantMock.js";
import {
  classifyAssistantIntent,
  resolveAgentForIntent,
  type AssistantIntent,
  type AssistantReply,
} from "./assistantRegistry.js";

export function getAssistantLlmProvider(): "mock" | "openai" {
  const provider = process.env.ASSISTANT_LLM_PROVIDER?.trim().toLowerCase();
  if (provider === "openai") {
    return "openai";
  }
  return "mock";
}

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
  llm_provider: "mock" | "openai";
  replies: AssistantReply[];
}

export function generateAssistantReply(
  input: GenerateAssistantReplyInput
): RoutedAssistantReply {
  const intent = input.intent ?? classifyAssistantIntent(input.userText);
  const agent = resolveAgentForIntent(intent);
  const llm_provider = getAssistantLlmProvider();

  const replies = generateMockAssistantReply({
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

  return {
    intent,
    agent_id: agent.id,
    agent_label: agent.label,
    llm_provider,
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
