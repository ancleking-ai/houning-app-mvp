interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  const win = window as Window & {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() != null;
}

export function listenForSpeech(): Promise<{ transcript: string; confidence?: number }> {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    return Promise.reject(new Error("当前浏览器不支持语音输入"));
  }

  return new Promise((resolve, reject) => {
    const recognition = new Ctor();
    recognition.lang = "zh-CN";
    recognition.continuous = false;
    recognition.interimResults = false;

    let settled = false;

    recognition.onresult = (event) => {
      const result = event.results[0];
      const transcript = result?.[0]?.transcript?.trim() ?? "";
      if (!transcript) {
        if (!settled) {
          settled = true;
          reject(new Error("没有听清，请再试一次"));
        }
        return;
      }
      if (!settled) {
        settled = true;
        resolve({ transcript });
      }
    };

    recognition.onerror = (event) => {
      if (settled) {
        return;
      }
      settled = true;
      if (event.error === "not-allowed") {
        reject(new Error("请允许麦克风权限后重试"));
        return;
      }
      reject(new Error("语音识别失败，请改用文字输入"));
    };

    recognition.onend = () => {
      if (!settled) {
        settled = true;
        reject(new Error("没有听清，请再试一次"));
      }
    };

    try {
      recognition.start();
    } catch {
      settled = true;
      reject(new Error("无法启动语音识别"));
    }
  });
}
