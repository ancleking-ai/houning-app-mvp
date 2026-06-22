import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const PUBLIC_CHAT_DIR = path.resolve(
  __dirname,
  "../../../client/public/chat"
);

const ALLOWED_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

export const MAX_CHAT_IMAGE_BYTES = 2 * 1024 * 1024;

export function saveChatImage(input: {
  session_id: string;
  message_id: string;
  image_base64: string;
  content_type: string;
}): string {
  if (!/^[A-Za-z0-9_-]+$/.test(input.session_id)) {
    throw new Error("session_id 格式无效");
  }
  if (!/^[A-Za-z0-9_-]+$/.test(input.message_id)) {
    throw new Error("message_id 格式无效");
  }

  const ext = ALLOWED_MIME[input.content_type.toLowerCase()];
  if (!ext) {
    throw new Error("仅支持 JPEG / PNG / WebP 图片");
  }

  const normalized = input.image_base64.replace(/^data:[^;]+;base64,/, "").trim();
  const buffer = Buffer.from(normalized, "base64");
  if (buffer.length === 0 || buffer.length > MAX_CHAT_IMAGE_BYTES) {
    throw new Error("图片无效或超过 2MB");
  }

  const dir = path.join(PUBLIC_CHAT_DIR, input.session_id);
  fs.mkdirSync(dir, { recursive: true });

  const filename = `${input.message_id}${ext}`;
  fs.writeFileSync(path.join(dir, filename), buffer);
  return `/chat/${input.session_id}/${filename}`;
}
