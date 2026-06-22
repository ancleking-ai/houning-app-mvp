import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const PUBLIC_POSTS_DIR = path.resolve(
  __dirname,
  "../../../client/public/posts"
);

const ALLOWED_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

export const MAX_POST_IMAGE_BYTES = 2 * 1024 * 1024;

export function savePostImages(
  postId: string,
  images: { image_base64: string; content_type: string }[]
): string[] {
  if (!/^[A-Za-z0-9_-]+$/.test(postId)) {
    throw new Error("post_id 格式无效");
  }
  if (images.length < 1 || images.length > 3) {
    throw new Error("请上传 1～3 张图片");
  }

  const dir = path.join(PUBLIC_POSTS_DIR, postId);
  fs.mkdirSync(dir, { recursive: true });

  const urls: string[] = [];
  images.forEach((image, index) => {
    const ext = ALLOWED_MIME[image.content_type.toLowerCase()];
    if (!ext) {
      throw new Error("仅支持 JPEG / PNG / WebP 图片");
    }

    const normalized = image.image_base64.replace(/^data:[^;]+;base64,/, "").trim();
    const buffer = Buffer.from(normalized, "base64");
    if (buffer.length === 0 || buffer.length > MAX_POST_IMAGE_BYTES) {
      throw new Error("图片无效或超过 2MB");
    }

    const filename = `${index}${ext}`;
    fs.writeFileSync(path.join(dir, filename), buffer);
    urls.push(`/posts/${postId}/${filename}`);
  });

  return urls;
}
