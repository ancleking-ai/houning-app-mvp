import { useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import CameraCaptureModal from "../components/media/CameraCaptureModal";
import ImageSourceSheet, { isCameraCaptureSupported } from "../components/media/ImageSourceSheet";
import { MpPage } from "../components/mp";
import { useUser } from "../context/UserContext";
import { readFileAsBase64 } from "../utils/mediaFile";

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

interface PendingImage {
  preview: string;
  content_type: string;
  image_base64: string;
}

export default function PlazaPublishPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const recipeId = searchParams.get("recipe_id") ?? "";
  const captionSeed = searchParams.get("caption") ?? "";
  const { user } = useUser();
  const albumInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [images, setImages] = useState<PendingImage[]>([]);
  const [caption, setCaption] = useState(() =>
    captionSeed ? decodeURIComponent(captionSeed) : ""
  );
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sourceSheetOpen, setSourceSheetOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);

  const addFile = async (file: File) => {
    if (!ALLOWED.has(file.type)) {
      setError("仅支持 JPG / PNG / WebP");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("单张图片不能超过 2MB");
      return;
    }
    setError(null);
    const image_base64 = await readFileAsBase64(file);
    const preview = URL.createObjectURL(file);
    setImages((prev) => {
      if (prev.length >= 3) {
        URL.revokeObjectURL(preview);
        return prev;
      }
      return [
        ...prev,
        {
          preview,
          content_type: file.type,
          image_base64,
        },
      ];
    });
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files) {
      return;
    }
    for (const file of Array.from(files)) {
      await addFile(file);
    }
  };

  const removeImage = (index: number) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  const openAddImage = () => {
    if (images.length >= 3) {
      return;
    }
    setSourceSheetOpen(true);
  };

  const handlePickCamera = () => {
    setSourceSheetOpen(false);
    if (isCameraCaptureSupported()) {
      setCameraOpen(true);
      return;
    }
    cameraInputRef.current?.click();
  };

  const handlePickAlbum = () => {
    setSourceSheetOpen(false);
    albumInputRef.current?.click();
  };

  const handlePublish = async () => {
    if (!user) {
      setError("请先进入 App 完成用户初始化");
      return;
    }

    if (images.length < 1) {
      setError("请至少添加 1 张图片");
      return;
    }
    setPublishing(true);
    setError(null);
    try {
      const result = await api.publishPlazaPost({
        user_id: user.user_id,
        caption: caption.trim() || undefined,
        recipe_id: recipeId || undefined,
        images: images.map(({ image_base64, content_type }) => ({
          image_base64,
          content_type,
        })),
      });
      navigate(`/plaza/posts/${result.post.post_id}`, {
        replace: true,
        state: result.issued_coupon ? { issuedCoupon: result.issued_coupon } : undefined,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "发布失败");
    } finally {
      setPublishing(false);
    }
  };

  return (
    <MpPage>
      <header className="flex items-center justify-between border-b border-gray-200 bg-white px-4 py-3">
        <button type="button" onClick={() => navigate(-1)} className="text-sm text-gray-600">
          取消
        </button>
        <h1 className="text-base font-semibold text-gray-900">发布晒菜</h1>
        <button
          type="button"
          disabled={publishing || images.length === 0}
          onClick={() => void handlePublish()}
          className="text-sm font-medium text-pdd-red disabled:opacity-50"
        >
          {publishing ? "发布中…" : "发布"}
        </button>
      </header>

      <div className="space-y-4 px-4 py-4">
        {error && (
          <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
        )}

        <div>
          <p className="mb-2 text-sm text-gray-600">成品照片（1～3 张）</p>
          <div className="flex flex-wrap gap-2">
            {images.map((image, index) => (
              <div key={image.preview} className="relative h-24 w-24">
                <img
                  src={image.preview}
                  alt=""
                  className="h-full w-full rounded-lg object-cover"
                />
                <button
                  type="button"
                  onClick={() => removeImage(index)}
                  className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-xs text-white"
                >
                  ×
                </button>
              </div>
            ))}
            {images.length < 3 && (
              <button
                type="button"
                onClick={openAddImage}
                className="flex h-24 w-24 items-center justify-center rounded-lg border border-dashed border-gray-300 text-2xl text-gray-400 active:bg-gray-50"
                aria-label="添加照片"
              >
                +
              </button>
            )}
          </div>
          <input
            ref={albumInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            onChange={(event) => {
              void handleFiles(event.target.files);
              event.target.value = "";
            }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            className="hidden"
            onChange={(event) => {
              void handleFiles(event.target.files);
              event.target.value = "";
            }}
          />
          <p className="mt-2 text-xs text-wx-secondary">
            支持拍照或从相册选择，需 HTTPS 或 localhost 才能使用相机
          </p>
        </div>

        {recipeId && <p className="text-xs text-pdd-red">已关联菜谱：{recipeId}</p>}

        <label className="block">
          <span className="text-sm text-gray-600">说点什么（可选）</span>
          <textarea
            value={caption}
            onChange={(event) => setCaption(event.target.value)}
            maxLength={200}
            rows={4}
            placeholder="分享一下心得…"
            className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
        </label>
      </div>

      <ImageSourceSheet
        open={sourceSheetOpen}
        onClose={() => setSourceSheetOpen(false)}
        onCamera={handlePickCamera}
        onAlbum={handlePickAlbum}
      />

      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => void addFile(file)}
      />
    </MpPage>
  );
}
