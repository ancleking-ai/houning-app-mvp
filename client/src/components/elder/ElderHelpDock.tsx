import { useCallback, useEffect, useRef, useState } from "react";
import {
  ELDER_DEFAULT_STORE_PHONE,
  ELDER_HELP_HINT,
  ELDER_STORE_NAME,
} from "../../constants/elderMode";
import { api } from "../../api/client";
import { useAssistant } from "../../context/AssistantContext";
import { useUser } from "../../context/UserContext";
import { trackEvent } from "../../utils/analytics";
import {
  isSpeechRecognitionSupported,
  listenForSpeech,
} from "../../utils/speechRecognition";
import ElderStaffAssistDialog, { telHref } from "./ElderStaffAssistDialog";

const LONG_PRESS_MS = 450;

interface ElderHelpDockProps {
  visible: boolean;
}

export default function ElderHelpDock({ visible }: ElderHelpDockProps) {
  const { user } = useUser();
  const { openAssistantWithPrompt, drawerOpen } = useAssistant();
  const [assistOpen, setAssistOpen] = useState(false);
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [notifyDone, setNotifyDone] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [storePhone, setStorePhone] = useState(ELDER_DEFAULT_STORE_PHONE);
  const [storeName, setStoreName] = useState(ELDER_STORE_NAME);
  const longPressTriggeredRef = useRef(false);
  const pressTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    void api
      .getElderModeConfig()
      .then((config) => {
        if (cancelled) {
          return;
        }
        if (config.store_phone) {
          setStorePhone(config.store_phone);
        }
        if (config.store_name) {
          setStoreName(config.store_name);
        }
      })
      .catch(() => {
        /* keep defaults */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const clearPressTimer = useCallback(() => {
    if (pressTimerRef.current != null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  }, []);

  const startVoiceCapture = useCallback(async () => {
    if (!isSpeechRecognitionSupported()) {
      setVoiceError("当前浏览器不支持语音，已为您打开小宁");
      openAssistantWithPrompt("您可以说出想买的东西");
      return;
    }

    setVoiceError(null);
    setListening(true);
    trackEvent("elder_help_dock_voice");

    try {
      const { transcript } = await listenForSpeech();
      openAssistantWithPrompt(transcript);
    } catch (err) {
      const message = err instanceof Error ? err.message : "没有听清，请再试一次";
      setVoiceError(message);
      openAssistantWithPrompt("您可以说出想买的东西");
    } finally {
      setListening(false);
    }
  }, [openAssistantWithPrompt]);

  const notifyStore = useCallback(
    async (source: "help_dock" | "phone", note?: string) => {
      if (!user?.user_id) {
        return false;
      }
      setNotifyBusy(true);
      try {
        await api.createElderAssistRequest({
          user_id: user.user_id,
          source,
          note,
        });
        setNotifyDone(true);
        trackEvent("elder_assist_request", { source });
        return true;
      } catch {
        return false;
      } finally {
        setNotifyBusy(false);
      }
    },
    [user?.user_id]
  );

  const handleVoicePointerDown = () => {
    longPressTriggeredRef.current = false;
    clearPressTimer();
    pressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      void startVoiceCapture();
    }, LONG_PRESS_MS);
  };

  const handleVoicePointerUp = () => {
    clearPressTimer();
    if (longPressTriggeredRef.current) {
      return;
    }
    trackEvent("elder_help_dock_voice");
    openAssistantWithPrompt("您可以说出想买的东西");
  };

  if (!visible || drawerOpen) {
    return null;
  }

  return (
    <>
      <ElderStaffAssistDialog
        open={assistOpen}
        storePhone={storePhone}
        storeName={storeName}
        notifyBusy={notifyBusy}
        notifyDone={notifyDone}
        onNotifyStore={() => {
          void notifyStore("help_dock", "Help Dock · 通知门店帮忙");
        }}
        onCall={() => {
          void notifyStore("phone", "Help Dock · 打电话").finally(() => {
            window.location.href = telHref(storePhone);
          });
        }}
        onAskAssistant={() => {
          setAssistOpen(false);
          openAssistantWithPrompt("找店长");
        }}
        onCancel={() => {
          setAssistOpen(false);
          setNotifyDone(false);
        }}
      />

      <div className="elder-help-dock" aria-label="长辈模式求助">
        <p className="elder-help-dock-hint">{ELDER_HELP_HINT}</p>
        {voiceError && (
          <p className="elder-help-dock-error" role="status">
            {voiceError}
          </p>
        )}
        <div className="elder-help-dock-actions">
          <button
            type="button"
            className="elder-help-dock-btn"
            aria-label={listening ? "正在聆听" : "按住说话找小宁"}
            onPointerDown={handleVoicePointerDown}
            onPointerUp={handleVoicePointerUp}
            onPointerLeave={clearPressTimer}
            onPointerCancel={clearPressTimer}
          >
            <span className="elder-help-dock-btn-icon" aria-hidden>
              🎤
            </span>
            <span>{listening ? "正在听…" : "按住说话找小宁"}</span>
          </button>
          <button
            type="button"
            className="elder-help-dock-btn"
            aria-label="呼叫店员"
            onClick={() => {
              trackEvent("elder_help_dock_phone");
              setNotifyDone(false);
              setAssistOpen(true);
            }}
          >
            <span className="elder-help-dock-btn-icon" aria-hidden>
              📞
            </span>
            <span>呼叫店员</span>
          </button>
        </div>
      </div>
    </>
  );
}
