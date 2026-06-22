import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getProductImageUrl as getProductSvgUrl } from "../constants/productImages.js";
import { getRecipeImageUrl as getRecipeSvgUrl } from "../constants/recipeImages.js";
import { PUBLIC_PRODUCTS_DIR } from "./productImagePath.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const PUBLIC_RECIPES_DIR = path.resolve(
  __dirname,
  "../../../client/public/recipes"
);

const LOCAL_IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".webp", ".png"] as const;

const ALLOWED_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

export type ImageEntity = "product" | "recipe";

const ENTITY_DIR: Record<ImageEntity, string> = {
  product: PUBLIC_PRODUCTS_DIR,
  recipe: PUBLIC_RECIPES_DIR,
};

const ENTITY_URL_PREFIX: Record<ImageEntity, string> = {
  product: "/products",
  recipe: "/recipes",
};

function assertSafeEntityId(entityId: string): void {
  if (!/^[A-Za-z0-9_-]+$/.test(entityId)) {
    throw new Error("ID 格式无效");
  }
}

function findLocalImageUrl(dir: string, urlPrefix: string, entityId: string): string | null {
  for (const ext of LOCAL_IMAGE_EXTENSIONS) {
    const filename = `${entityId}${ext}`;
    if (fs.existsSync(path.join(dir, filename))) {
      return `${urlPrefix}/${filename}`;
    }
  }
  return null;
}

export function resolveRecipeImageUrl(recipeId: string): string {
  return (
    findLocalImageUrl(PUBLIC_RECIPES_DIR, "/recipes", recipeId) ??
    getRecipeSvgUrl(recipeId)
  );
}

export function saveEntityImage(
  entity: ImageEntity,
  entityId: string,
  dataBase64: string,
  contentType: string
): string {
  assertSafeEntityId(entityId);

  const ext = ALLOWED_MIME[contentType.toLowerCase()];
  if (!ext) {
    throw new Error("仅支持 JPEG / PNG / WebP 图片");
  }

  const normalized = dataBase64.replace(/^data:[^;]+;base64,/, "").trim();
  if (!normalized) {
    throw new Error("图片数据无效");
  }

  const buffer = Buffer.from(normalized, "base64");
  if (buffer.length === 0) {
    throw new Error("图片数据无效");
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new Error("图片不能超过 2MB");
  }

  const dir = ENTITY_DIR[entity];
  fs.mkdirSync(dir, { recursive: true });

  for (const other of LOCAL_IMAGE_EXTENSIONS) {
    const existing = path.join(dir, `${entityId}${other}`);
    if (fs.existsSync(existing)) {
      fs.unlinkSync(existing);
    }
  }

  const filename = `${entityId}${ext}`;
  fs.writeFileSync(path.join(dir, filename), buffer);

  return `${ENTITY_URL_PREFIX[entity]}/${filename}`;
}

export function defaultImageUrl(entity: ImageEntity, entityId: string): string {
  return entity === "product" ? getProductSvgUrl(entityId) : getRecipeSvgUrl(entityId);
}
