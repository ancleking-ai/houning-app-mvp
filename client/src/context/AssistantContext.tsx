import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { api, ApiError } from "../api/client";
import AssistantLoginGate from "../components/assistant/AssistantLoginGate";
import { buildAssistantEntryContext, withElderAssistantContext } from "../utils/assistantEntryContext";
import { ASSISTANT_OPEN_EVENT } from "../utils/assistantBridge";
import { trackEvent } from "../utils/analytics";
import type { AssistantQuickReply, ChatMessage, ChatSession } from "../types/api";
import { useUser } from "./UserContext";

interface AssistantContextValue {
  drawerOpen: boolean;
  loginGateOpen: boolean;
  fullscreen: boolean;
  session: ChatSession | null;
  messages: ChatMessage[];
  loading: boolean;
  sending: boolean;
  actingMessageId: string | null;
  error: string | null;
  isElderMode: boolean;
  tabBarVisible: boolean;
  openAssistant: (extraContext?: Record<string, unknown>) => void;
  openAssistantWithPrompt: (text: string, extraContext?: Record<string, unknown>) => void;
  openSession: (sessionId: string) => Promise<void>;
  closeAssistant: () => void;
  toggleFullscreen: () => void;
  closeLoginGate: () => void;
  sendMessage: (text: string) => Promise<void>;
  sendImageMessage: (content: string, previewUrl: string) => Promise<void>;
  sendVoiceMessage: (content: string, transcript: string) => Promise<void>;
  performCardAction: (messageId: string, actionId: string) => Promise<void>;
  performQuickReply: (reply: AssistantQuickReply) => Promise<void>;
  retryOpen: () => void;
}

const AssistantContext = createContext<AssistantContextValue | null>(null);

export function AssistantProvider({
  children,
  tabBarVisible,
}: {
  children: ReactNode;
  tabBarVisible: boolean;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isWechatLoggedIn, isElderMode, setUser, loading: userLoading } =
    useUser();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loginGateOpen, setLoginGateOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [session, setSession] = useState<ChatSession | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [actingMessageId, setActingMessageId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pendingContextRef = useRef<Record<string, unknown> | undefined>();
  const pendingPromptRef = useRef<string | null>(null);

  const loadSession = useCallback(
    async (extraContext?: Record<string, unknown>) => {
      const { entry_page, entry_context } = buildAssistantEntryContext(
        location,
        withElderAssistantContext(extraContext ?? {}, isElderMode)
      );

      setLoading(true);
      setError(null);

      try {
        const result = await api.openAssistant({ entry_page, entry_context });
        setSession(result.session);
        setMessages(result.messages);
        setDrawerOpen(true);
        if (isElderMode) {
          setFullscreen(true);
        }

        const seedPrompt = pendingPromptRef.current;
        pendingPromptRef.current = null;
        if (seedPrompt) {
          window.setTimeout(() => {
            void api
              .sendAssistantMessage(result.session.session_id, {
                content: seedPrompt,
                content_type: "text",
                client_message_id: crypto.randomUUID(),
                entry_context: withElderAssistantContext({}, isElderMode),
              })
              .then((sendResult) => {
                setSession(sendResult.session);
                setMessages((prev) => [
                  ...prev,
                  sendResult.user_message,
                  ...sendResult.assistant_messages,
                ]);
              })
              .catch((err) => {
                setError(err instanceof Error ? err.message : "发送失败");
              });
          }, 300);
        }
      } catch (err) {
        if (
          err instanceof ApiError &&
          (err.code === "ASSISTANT_WECHAT_REQUIRED" || err.status === 403)
        ) {
          setLoginGateOpen(true);
          return;
        }
        setError(err instanceof Error ? err.message : "打开小宁失败");
        setDrawerOpen(true);
      } finally {
        setLoading(false);
      }
    },
    [location, isElderMode]
  );

  const openAssistant = useCallback(
    (extraContext?: Record<string, unknown>) => {
      if (userLoading) {
        return;
      }

      trackEvent("assistant_fab_click", {
        logged_in: isWechatLoggedIn,
        entry_page: location.pathname,
      });

      pendingContextRef.current = extraContext;

      if (!isWechatLoggedIn) {
        setLoginGateOpen(true);
        return;
      }

      void loadSession(extraContext);
    },
    [userLoading, isWechatLoggedIn, location.pathname, loadSession]
  );

  const openAssistantWithPrompt = useCallback(
    (text: string, extraContext?: Record<string, unknown>) => {
      pendingPromptRef.current = text.trim();
      openAssistant(extraContext);
    },
    [openAssistant]
  );

  const openSession = useCallback(
    async (sessionId: string) => {
      if (!isWechatLoggedIn) {
        setLoginGateOpen(true);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const result = await api.resumeAssistantSession(sessionId);
        setSession(result.session);
        setMessages(result.messages);
        setDrawerOpen(true);
        if (isElderMode) {
          setFullscreen(true);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "打开对话失败");
      } finally {
        setLoading(false);
      }
    },
    [isWechatLoggedIn, isElderMode]
  );

  const onLoginSuccess = useCallback(() => {
    setLoginGateOpen(false);
    void loadSession(pendingContextRef.current);
  }, [loadSession]);

  const closeAssistant = useCallback(() => {
    setDrawerOpen(false);
    setError(null);
  }, []);

  const closeLoginGate = useCallback(() => {
    setLoginGateOpen(false);
  }, []);

  const toggleFullscreen = useCallback(() => {
    setFullscreen((value) => !value);
  }, []);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail ?? {};
      openAssistant(detail);
    };
    window.addEventListener(ASSISTANT_OPEN_EVENT, handler);
    return () => window.removeEventListener(ASSISTANT_OPEN_EVENT, handler);
  }, [openAssistant]);

  const appendAssistantMessages = useCallback(
    (result: { assistant_messages: ChatMessage[]; session: ChatSession }) => {
      setSession(result.session);
      setMessages((prev) => [...prev, ...result.assistant_messages]);
    },
    []
  );

  const submitUserMessage = useCallback(
    async (input: {
      content: string;
      content_type: "text" | "image" | "voice";
      optimistic: ChatMessage;
      stream?: boolean;
    }) => {
      if (!session || sending) {
        return;
      }

      setSending(true);
      setError(null);

      const client_message_id = input.optimistic.client_message_id ?? crypto.randomUUID();
      const useStreaming =
        input.stream !== false &&
        input.content_type === "text" &&
        import.meta.env.VITE_ASSISTANT_STREAMING === "true";

      let streamMessageId: string | null = null;
      if (useStreaming) {
        streamMessageId = `stream-${client_message_id}`;
        setMessages((prev) => [
          ...prev,
          {
            message_id: streamMessageId!,
            session_id: session.session_id,
            user_id: user?.user_id ?? "",
            role: "assistant",
            content_type: "text",
            content: "",
            metadata: { streaming: true },
            client_message_id: null,
            created_at: new Date().toISOString(),
          },
        ]);
      }

      trackEvent("assistant_message_send", {
        session_id: session.session_id,
        content_type: input.content_type,
      });

      try {
        const { entry_context } = buildAssistantEntryContext(
          location,
          withElderAssistantContext({}, isElderMode)
        );
        const result = await api.sendAssistantMessage(
          session.session_id,
          {
            content: input.content,
            content_type: input.content_type,
            client_message_id,
            entry_context,
          },
          useStreaming
            ? {
                stream: true,
                onChunk: (chunk) => {
                  if (!streamMessageId) {
                    return;
                  }
                  setMessages((prev) =>
                    prev.map((m) =>
                      m.message_id === streamMessageId
                        ? { ...m, content: m.content + chunk }
                        : m
                    )
                  );
                },
              }
            : undefined
        );

        setSession(result.session);
        setMessages((prev) => {
          const withoutOptimistic = prev.filter(
            (m) => m.message_id !== input.optimistic.message_id
          );
          const withoutStream = withoutOptimistic.filter(
            (m) => m.message_id !== streamMessageId
          );
          const withoutDupUser = withoutStream.filter(
            (m) => m.client_message_id !== client_message_id || m.role !== "user"
          );
          return [
            ...withoutDupUser,
            result.user_message,
            ...result.assistant_messages,
          ];
        });
      } catch (err) {
        setMessages((prev) =>
          prev.filter(
            (m) =>
              m.message_id !== input.optimistic.message_id &&
              m.message_id !== streamMessageId
          )
        );
        setError(err instanceof Error ? err.message : "发送失败");
      } finally {
        setSending(false);
      }
    },
    [session, sending, user?.user_id, location]
  );

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || !session || sending) {
        return;
      }

      const client_message_id = crypto.randomUUID();
      const optimistic: ChatMessage = {
        message_id: `local-${client_message_id}`,
        session_id: session.session_id,
        user_id: user?.user_id ?? "",
        role: "user",
        content_type: "text",
        content: trimmed,
        metadata: {},
        client_message_id,
        created_at: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, optimistic]);
      await submitUserMessage({
        content: trimmed,
        content_type: "text",
        optimistic,
      });
    },
    [session, sending, user?.user_id, submitUserMessage]
  );

  const sendImageMessage = useCallback(
    async (content: string, previewUrl: string) => {
      if (!session || sending) {
        return;
      }

      const client_message_id = crypto.randomUUID();
      const optimistic: ChatMessage = {
        message_id: `local-${client_message_id}`,
        session_id: session.session_id,
        user_id: user?.user_id ?? "",
        role: "user",
        content_type: "image",
        content: JSON.stringify({
          image_url: previewUrl,
          mime: "image/jpeg",
          preview: true,
        }),
        metadata: { preview_url: previewUrl },
        client_message_id,
        created_at: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, optimistic]);
      await submitUserMessage({
        content,
        content_type: "image",
        optimistic,
        stream: false,
      });
    },
    [session, sending, submitUserMessage]
  );

  const sendVoiceMessage = useCallback(
    async (content: string, transcript: string) => {
      if (!session || sending) {
        return;
      }

      const client_message_id = crypto.randomUUID();
      const optimistic: ChatMessage = {
        message_id: `local-${client_message_id}`,
        session_id: session.session_id,
        user_id: user?.user_id ?? "",
        role: "user",
        content_type: "voice",
        content,
        metadata: { input_mode: "voice", transcript },
        client_message_id,
        created_at: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, optimistic]);
      await submitUserMessage({
        content,
        content_type: "voice",
        optimistic,
        stream: false,
      });
    },
    [session, sending, submitUserMessage]
  );

  const performCardAction = useCallback(
    async (messageId: string, actionId: string) => {
      if (!session || actingMessageId) {
        return;
      }

      setActingMessageId(messageId);
      setError(null);

      trackEvent("assistant_card_action", {
        session_id: session.session_id,
        message_id: messageId,
        action_id: actionId,
      });

      try {
        const result = await api.sendAssistantAction(session.session_id, {
          message_id: messageId,
          action_id: actionId,
        });
        const refreshed = await api.getAssistantMessages(session.session_id);
        setSession(result.session);
        setMessages([...refreshed.messages, ...result.assistant_messages]);

        const navigate = result.assistant_messages.find(
          (m) => typeof m.metadata.navigate === "string"
        )?.metadata.navigate;
        if (typeof navigate === "string") {
          window.location.href = navigate;
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "操作失败");
      } finally {
        setActingMessageId(null);
      }
    },
    [session, actingMessageId, appendAssistantMessages]
  );

  const performQuickReply = useCallback(
    async (reply: AssistantQuickReply) => {
      if (!session || sending) {
        return;
      }

      if (reply.action === "send_text" && reply.value) {
        await sendMessage(reply.value);
        return;
      }

      if (reply.action === "invoke_tool" && reply.value) {
        setSending(true);
        setError(null);
        try {
          const result = await api.invokeAssistantQuickReply(session.session_id, reply.value);
          appendAssistantMessages(result);
        } catch (err) {
          setError(err instanceof Error ? err.message : "操作失败");
        } finally {
          setSending(false);
        }
        return;
      }

      if (reply.action === "open_url" && reply.value) {
        setDrawerOpen(false);
        navigate(reply.value, {
          state: reply.value.startsWith("/recipes/")
            ? { source: "post_purchase" as const }
            : undefined,
        });
      }
    },
    [session, sending, appendAssistantMessages, sendMessage, navigate]
  );

  const retryOpen = useCallback(() => {
    void loadSession(pendingContextRef.current);
  }, [loadSession]);

  const value = useMemo(
    () => ({
      drawerOpen,
      loginGateOpen,
      fullscreen,
      session,
      messages,
      loading,
      sending,
      actingMessageId,
      error,
      isElderMode,
      tabBarVisible,
      openAssistant,
      openAssistantWithPrompt,
      openSession,
      closeAssistant,
      toggleFullscreen,
      closeLoginGate,
      sendMessage,
      sendImageMessage,
      sendVoiceMessage,
      performCardAction,
      performQuickReply,
      retryOpen,
    }),
    [
      drawerOpen,
      loginGateOpen,
      fullscreen,
      session,
      messages,
      loading,
      sending,
      actingMessageId,
      error,
      isElderMode,
      tabBarVisible,
      openAssistant,
      openAssistantWithPrompt,
      openSession,
      closeAssistant,
      toggleFullscreen,
      closeLoginGate,
      sendMessage,
      sendImageMessage,
      sendVoiceMessage,
      performCardAction,
      performQuickReply,
      retryOpen,
    ]
  );

  return (
    <AssistantContext.Provider value={value}>
      {children}
      {loginGateOpen && (
        <AssistantLoginGate
          user={user}
          onUserUpdated={setUser}
          onClose={closeLoginGate}
          onSuccess={onLoginSuccess}
        />
      )}
    </AssistantContext.Provider>
  );
}

export function useAssistant(): AssistantContextValue {
  const ctx = useContext(AssistantContext);
  if (!ctx) {
    throw new Error("useAssistant must be used within AssistantProvider");
  }
  return ctx;
}
