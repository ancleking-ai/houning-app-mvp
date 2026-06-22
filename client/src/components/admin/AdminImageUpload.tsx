import { useRef, useState } from "react";
import { AdminApiError, adminApi } from "../../api/admin";

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== "string") {
        reject(new Error("读取文件失败"));
        return;
      }
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error("读取文件失败"));
    reader.readAsDataURL(file);
  });
}

interface AdminImageUploadProps {
  entity: "product" | "recipe";
  entityId: string;
  imageUrl: string | null;
  alt: string;
  onUploaded: (imageUrl: string) => void;
  size?: "sm" | "md";
}

export default function AdminImageUpload({
  entity,
  entityId,
  imageUrl,
  alt,
  onUploaded,
  size = "sm",
}: AdminImageUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cacheKey, setCacheKey] = useState(0);

  const previewUrl = imageUrl ? `${imageUrl}?v=${cacheKey}` : null;
  const boxClass = size === "md" ? "h-20 w-20" : "h-10 w-10";

  const handleFile = async (file: File | undefined) => {
    if (!file) {
      return;
    }
    setError(null);
    if (!ALLOWED.has(file.type)) {
      setError("仅支持 JPG / PNG / WebP");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("图片不能超过 2MB");
      return;
    }

    setUploading(true);
    try {
      const image_base64 = await readFileAsBase64(file);
      const result =
        entity === "product"
          ? await adminApi.uploadProductImage(entityId, image_base64, file.type)
          : await adminApi.uploadRecipeImage(entityId, image_base64, file.type);
      setCacheKey(Date.now());
      onUploaded(result.image_url);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "上传失败");
    } finally {
      setUploading(false);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  };

  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex items-center gap-2">
        <div
          className={`${boxClass} shrink-0 overflow-hidden rounded-lg bg-gray-100 ring-1 ring-gray-200`}
        >
          {previewUrl ? (
            <img src={previewUrl} alt={alt} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[10px] text-gray-400">
              无图
            </div>
          )}
        </div>
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="text-xs text-emerald-600 disabled:opacity-50"
        >
          {uploading ? "上传中…" : "换图"}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(event) => void handleFile(event.target.files?.[0])}
        />
      </div>
      {error && <p className="text-[10px] text-red-600">{error}</p>}
    </div>
  );
}
