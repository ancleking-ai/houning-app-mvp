import { useEffect, useState } from "react";

import { useAssistant } from "../../context/AssistantContext";

import { useUser } from "../../context/UserContext";
import { api } from "../../api/client";
import { STORE_NAME } from "../../constants/brand";

import AssistantInput from "./AssistantInput";

import AssistantMessageList from "./AssistantMessageList";

import AssistantWatchPanel from "./AssistantWatchPanel";



interface AssistantDrawerProps {

  open: boolean;

  onClose: () => void;

}



export default function AssistantDrawer({ open, onClose }: AssistantDrawerProps) {

  const {

    fullscreen,

    toggleFullscreen,

    session,

    messages,

    loading,

    sending,

    actingMessageId,

    error,

    isElderMode,

    sendMessage,

    sendImageMessage,

    sendVoiceMessage,

    performCardAction,

    performQuickReply,

    retryOpen,

  } = useAssistant();

  const { isWechatLoggedIn } = useUser();
  const [llmProviderLabel, setLlmProviderLabel] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !isWechatLoggedIn) {
      return;
    }
    void api.getAssistantStatus().then((status) => {
      setLlmProviderLabel(
        status.llm_configured && status.llm_provider_label
          ? status.llm_provider_label
          : null
      );
    });
  }, [open, isWechatLoggedIn]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);



  if (!open) {

    return null;

  }



  return (

    <div className="assistant-drawer-root" role="presentation">

      <button

        type="button"

        className="assistant-drawer-backdrop"

        aria-label="关闭小宁"

        onClick={onClose}

      />

      <div

        className={[

          "assistant-drawer-panel",

          fullscreen ? "assistant-drawer-fullscreen" : "",

        ].join(" ")}

        role="dialog"

        aria-modal="true"

        aria-labelledby="assistant-drawer-title"

      >

        <header className="assistant-drawer-header">

          <div className="min-w-0 flex-1">

            <h2 id="assistant-drawer-title" className="text-wx font-medium text-wx-text">

              小宁

            </h2>

            <p className="truncate text-wx-xs text-wx-secondary">
              {STORE_NAME}助手
              {llmProviderLabel && (
                <span className="text-emerald-600"> · {llmProviderLabel}</span>
              )}
            </p>

          </div>

          <div className="flex shrink-0 items-center gap-2">

            <button

              type="button"

              className="assistant-drawer-icon-btn"

              aria-label={fullscreen ? "收起" : "全屏"}

              onClick={toggleFullscreen}

            >

              {fullscreen ? "收起" : "全屏"}

            </button>

            <button

              type="button"

              className="assistant-drawer-icon-btn"

              aria-label="关闭"

              onClick={onClose}

            >

              关闭

            </button>

          </div>

        </header>



        {error && !session && (

          <div className="border-b border-wx-border bg-red-50 px-4 py-2 text-wx-xs text-wx-red">

            {error}

            <button type="button" className="ml-2 underline" onClick={retryOpen}>

              重试

            </button>

          </div>

        )}



        <AssistantWatchPanel enabled={isWechatLoggedIn} />



        <AssistantMessageList

          messages={messages}

          loading={loading}

          isElderMode={isElderMode}

          actingMessageId={actingMessageId}

          sending={sending || Boolean(actingMessageId)}

          onCardAction={(messageId, actionId) => void performCardAction(messageId, actionId)}

          onQuickReply={(reply) => void performQuickReply(reply)}

        />



        {error && session && (

          <p className="px-3 py-1 text-center text-wx-xs text-wx-red">{error}</p>

        )}



        <AssistantInput

          onSend={(text) => void sendMessage(text)}

          onSendImage={(content, previewUrl) => void sendImageMessage(content, previewUrl)}

          onSendVoice={(content, transcript) => void sendVoiceMessage(content, transcript)}

          disabled={!session || loading || Boolean(actingMessageId)}

          sending={sending}

          isElderMode={isElderMode}

        />

      </div>

    </div>

  );

}


