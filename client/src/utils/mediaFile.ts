export const CHAT_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
export const CHAT_IMAGE_ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

export function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== "string") {
        reject(new Error("读取失败"));
        return;
      }
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error("读取失败"));
    reader.readAsDataURL(file);
  });
}

export function validateChatImageFile(file: File): string | null {
  if (!CHAT_IMAGE_ALLOWED.has(file.type)) {
    return "仅支持 JPG / PNG / WebP";
  }
  if (file.size > CHAT_IMAGE_MAX_BYTES) {
    return "单张图片不能超过 2MB";
  }
  return null;
}

export function buildImageMessageContent(input: {
  image_base64: string;
  content_type: string;
  caption?: string;
}): string {
  return JSON.stringify({
    image_base64: input.image_base64,
    content_type: input.content_type,
    ...(input.caption ? { caption: input.caption } : {}),
  });
}

export function buildVoiceMessageContent(transcript: string, confidence?: number): string {
  return JSON.stringify({
    transcript,
    input_mode: "voice",
    ...(confidence != null ? { confidence } : {}),
  });
}
