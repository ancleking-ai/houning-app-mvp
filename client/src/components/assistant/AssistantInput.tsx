import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  buildImageMessageContent,
  readFileAsBase64,
  validateChatImageFile,
} from "../../utils/mediaFile";
import { isSpeechRecognitionSupported, listenForSpeech } from "../../utils/speechRecognition";
import {
  AssistantAlbumIcon,
  AssistantMicIcon,
  AssistantSendIcon,
} from "./AssistantChatIcons";

const QUICK_PROMPTS_ELDER = ["买上次的", "帮我登记资料", "送货地址", "找店长"];
const QUICK_PROMPTS_FAMILY = ["你好", "鸡蛋降价通知我", "商品坏了怎么办"];

interface AssistantInputProps {
  onSend: (text: string) => void;
  onSendImage: (content: string, previewUrl: string) => void;
  onSendVoice: (content: string, transcript: string) => void;
  disabled?: boolean;
  sending?: boolean;
  isElderMode?: boolean;
}

export default function AssistantInput({
  onSend,
  onSendImage,
  onSendVoice,
  disabled = false,
  sending = false,
  isElderMode = false,
}: AssistantInputProps) {
  const [text, setText] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const prompts = isElderMode ? QUICK_PROMPTS_ELDER : QUICK_PROMPTS_FAMILY;
  const speechSupported = isSpeechRecognitionSupported();
  const hasText = text.trim().length > 0;
  const canSend = hasText && !disabled && !sending && !listening;

  const submit = () => {
    const trimmed = text.trim();
    if (!trimmed || disabled || sending) {
      return;
    }
    setInputError(null);
    onSend(trimmed);
    setText("");
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  };

  const handlePickImage = () => {
    if (disabled || sending) {
      return;
    }
    fileInputRef.current?.click();
  };

  const handleImageSelected = async (files: FileList | null) => {
    if (!files?.[0] || disabled || sending) {
      return;
    }
    const file = files[0];
    const validationError = validateChatImageFile(file);
    if (validationError) {
      setInputError(validationError);
      return;
    }

    setInputError(null);
    try {
      const image_base64 = await readFileAsBase64(file);
      const caption = text.trim();
      const content = buildImageMessageContent({
        image_base64,
        content_type: file.type,
        caption: caption || undefined,
      });
      onSendImage(content, URL.createObjectURL(file));
      setText("");
    } catch (err) {
      setInputError(err instanceof Error ? err.message : "图片读取失败");
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleVoice = async () => {
    if (disabled || sending || listening) {
      return;
    }
    if (!speechSupported) {
      setInputError("当前浏览器不支持语音输入，请改用文字");
      return;
    }

    setInputError(null);
    setListening(true);
    try {
      const result = await listenForSpeech();
      onSendVoice(
        JSON.stringify({
          transcript: result.transcript,
          input_mode: "voice",
          confidence: result.confidence ?? null,
        }),
        result.transcript
      );
    } catch (err) {
      setInputError(err instanceof Error ? err.message : "语音识别失败");
    } finally {
      setListening(false);
    }
  };

  return (
    <div className="assistant-input-area border-t border-wx-border bg-[#f7f7f7] px-2 py-2">
      <div className="mb-2 flex flex-wrap gap-2 px-1">
        {prompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={disabled || sending}
            className="assistant-quick-chip"
            onClick={() => onSend(prompt)}
          >
            {prompt}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="assistant-wx-input-bar">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(event) => void handleImageSelected(event.target.files)}
        />

        <button
          type="button"
          className={[
            "assistant-wx-icon-btn",
            listening ? "assistant-wx-icon-btn-active" : "",
          ].join(" ")}
          disabled={disabled || sending || listening}
          aria-label={listening ? "正在聆听" : "语音输入"}
          title={listening ? "正在聆听…" : "语音输入"}
          onClick={() => void handleVoice()}
        >
          {listening ? (
            <span className="assistant-wx-listening-dot" aria-hidden />
          ) : (
            <AssistantMicIcon active={listening} />
          )}
        </button>

        <textarea
          className={[
            "assistant-wx-text-input",
            isElderMode ? "assistant-text-input-elder" : "",
          ].join(" ")}
          rows={isElderMode ? 2 : 1}
          placeholder={listening ? "正在聆听…" : "问问小宁…"}
          value={text}
          disabled={disabled || sending || listening}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={handleKeyDown}
          aria-label="发送给小宁"
        />

        {hasText ? (
          <button
            type="submit"
            disabled={!canSend}
            className="assistant-wx-send-icon-btn"
            aria-label="发送"
            title="发送"
          >
            <AssistantSendIcon />
          </button>
        ) : (
          <button
            type="button"
            className="assistant-wx-icon-btn"
            disabled={disabled || sending || listening}
            aria-label="发送图片"
            title="相册"
            onClick={handlePickImage}
          >
            <AssistantAlbumIcon />
          </button>
        )}
      </form>

      {inputError && (
        <p className="mt-2 text-center text-wx-xs text-wx-red">{inputError}</p>
      )}
      {!speechSupported && (
        <p className="mt-1 text-center text-wx-xs text-wx-secondary/70">
          语音输入需 Chrome / Edge；点相册图标可发图片
        </p>
      )}
    </div>
  );
}
