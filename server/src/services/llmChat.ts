export type LlmProvider = "deepseek" | "openai";

const DEFAULT_DEEPSEEK_BASE_URL = "https://api.deepseek.com/v1";
const DEFAULT_DEEPSEEK_MODEL = "deepseek-v4-flash";
const DEFAULT_OPENAI_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_OPENAI_MODEL = "gpt-4o-mini";

export function getLlmProvider(): LlmProvider | null {
  if (process.env.DEEPSEEK_API_KEY?.trim()) {
    return "deepseek";
  }
  if (process.env.OPENAI_API_KEY?.trim()) {
    return "openai";
  }
  return null;
}

export function isLlmConfigured(): boolean {
  return getLlmProvider() !== null;
}

export function getLlmModel(): string {
  const provider = getLlmProvider();
  if (provider === "deepseek") {
    return process.env.DEEPSEEK_MODEL?.trim() || DEFAULT_DEEPSEEK_MODEL;
  }
  if (provider === "openai") {
    return process.env.OPENAI_MODEL?.trim() || DEFAULT_OPENAI_MODEL;
  }
  return DEFAULT_OPENAI_MODEL;
}

export function getLlmProviderLabel(): string | null {
  const provider = getLlmProvider();
  if (!provider) {
    return null;
  }
  if (provider === "deepseek") {
    return `DeepSeek · ${getLlmModel()}`;
  }
  return `OpenAI · ${getLlmModel()}`;
}

function getLlmApiKey(): string | null {
  const deepseek = process.env.DEEPSEEK_API_KEY?.trim();
  if (deepseek) {
    return deepseek;
  }
  return process.env.OPENAI_API_KEY?.trim() ?? null;
}

function getLlmBaseUrl(): string {
  const provider = getLlmProvider();
  if (provider === "deepseek") {
    const raw = process.env.DEEPSEEK_BASE_URL?.trim();
    return (raw || DEFAULT_DEEPSEEK_BASE_URL).replace(/\/$/, "");
  }
  const raw = process.env.OPENAI_BASE_URL?.trim();
  return (raw || DEFAULT_OPENAI_BASE_URL).replace(/\/$/, "");
}

export function getClosingNoteLlmTimeoutMs(): number {
  const value = Number(process.env.CLOSING_NOTE_LLM_TIMEOUT_MS ?? 8000);
  return Number.isFinite(value) && value >= 500 ? Math.round(value) : 8000;
}

export function getAdminAgentLlmTimeoutMs(): number {
  const value = Number(process.env.ADMIN_AGENT_LLM_TIMEOUT_MS ?? 15000);
  return Number.isFinite(value) && value >= 1000 ? Math.round(value) : 15000;
}

export function getAssistantLlmTimeoutMs(): number {
  const value = Number(process.env.ASSISTANT_LLM_TIMEOUT_MS ?? 12000);
  return Number.isFinite(value) && value >= 1000 ? Math.round(value) : 12000;
}

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface ChatCompletionResponse {
  choices?: { message?: { content?: string | null } }[];
}

function buildChatBody(input: {
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
}): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: getLlmModel(),
    temperature: input.temperature ?? (getLlmProvider() === "deepseek" ? 1.0 : 0.6),
    max_tokens: input.maxTokens ?? 1024,
    messages: input.messages,
  };

  if (input.jsonMode) {
    body.response_format = { type: "json_object" };
  }

  if (getLlmProvider() === "deepseek") {
    body.thinking = { type: "disabled" };
  }

  return body;
}

async function chatCompletion(input: {
  messages: ChatMessage[];
  timeoutMs?: number;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
}): Promise<string | null> {
  const apiKey = getLlmApiKey();
  if (!apiKey) {
    return null;
  }

  const timeoutMs = input.timeoutMs ?? getClosingNoteLlmTimeoutMs();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${getLlmBaseUrl()}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(
        buildChatBody({
          messages: input.messages,
          temperature: input.temperature,
          maxTokens: input.maxTokens,
          jsonMode: input.jsonMode,
        })
      ),
      signal: controller.signal,
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.warn(
        `[llm] ${getLlmProvider() ?? "unknown"} request failed: ${response.status}${detail ? ` ${detail.slice(0, 200)}` : ""}`
      );
      return null;
    }

    const payload = (await response.json()) as ChatCompletionResponse;
    return payload.choices?.[0]?.message?.content?.trim() ?? null;
  } catch (err) {
    if (err instanceof Error && err.name !== "AbortError") {
      console.warn(`[llm] ${getLlmProvider() ?? "unknown"} error: ${err.message}`);
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function chatCompletionText(input: {
  system: string;
  messages: { role: "user" | "assistant"; content: string }[];
  timeoutMs?: number;
  temperature?: number;
  maxTokens?: number;
}): Promise<string | null> {
  return chatCompletion({
    messages: [{ role: "system", content: input.system }, ...input.messages],
    timeoutMs: input.timeoutMs,
    temperature: input.temperature,
    maxTokens: input.maxTokens,
  });
}

export async function chatCompletionJson<T>(input: {
  system: string;
  user: string;
  timeoutMs?: number;
}): Promise<T | null> {
  const content = await chatCompletion({
    messages: [
      { role: "system", content: input.system },
      { role: "user", content: input.user },
    ],
    timeoutMs: input.timeoutMs,
    maxTokens: 512,
    jsonMode: true,
  });

  if (!content) {
    return null;
  }

  try {
    return JSON.parse(content) as T;
  } catch {
    return null;
  }
}
