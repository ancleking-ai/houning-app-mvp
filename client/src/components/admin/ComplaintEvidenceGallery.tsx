import { useCallback, useEffect, useState } from "react";
import type { ComplaintEvidence } from "../../types/api";

function resolveEvidenceImageSrc(imageUrl: string): string | null {
  if (!imageUrl || imageUrl.startsWith("assistant://")) {
    return null;
  }
  return imageUrl;
}

function isMockEvidenceUrl(imageUrl: string): boolean {
  return imageUrl.startsWith("assistant://");
}

interface ComplaintEvidenceGalleryProps {
  evidence: ComplaintEvidence[] | undefined;
  compact?: boolean;
}

export default function ComplaintEvidenceGallery({
  evidence,
  compact = false,
}: ComplaintEvidenceGalleryProps) {
  const items = evidence ?? [];
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const closeLightbox = useCallback(() => setActiveIndex(null), []);

  useEffect(() => {
    if (activeIndex === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeLightbox();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, closeLightbox]);

  const activeItem = activeIndex !== null ? items[activeIndex] : null;
  const activeSrc = activeItem ? resolveEvidenceImageSrc(activeItem.image_url) : null;

  return (
    <div className={compact ? "" : "mt-3"}>
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-medium text-gray-900">凭证照片</h4>
        <span className="text-xs text-gray-500">
          {items.length > 0 ? `${items.length} 张` : "暂无"}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="mt-2 rounded-lg border border-dashed border-amber-200 bg-amber-50 px-3 py-4 text-center text-sm text-amber-800">
          会员尚未上传凭证照片
          {!compact && "。待补凭证状态下可联系会员补充，或查看小宁对话中的图片。"}
        </p>
      ) : (
        <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {items.map((item, index) => {
            const src = resolveEvidenceImageSrc(item.image_url);
            const mock = isMockEvidenceUrl(item.image_url);

            return (
              <button
                key={item.evidence_id}
                type="button"
                onClick={() => setActiveIndex(index)}
                className="group relative aspect-square overflow-hidden rounded-lg border border-gray-200 bg-gray-50 text-left"
              >
                {src ? (
                  <img
                    src={src}
                    alt={`凭证 ${index + 1}`}
                    className="h-full w-full object-cover transition group-hover:scale-105"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-1 px-2 text-center text-xs text-gray-500">
                    <span aria-hidden>🖼️</span>
                    {mock ? "演示凭证" : "无法预览"}
                  </div>
                )}
                <span className="absolute bottom-0 left-0 right-0 bg-black/45 px-1 py-0.5 text-[10px] text-white">
                  {new Date(item.uploaded_at).toLocaleString(undefined, {
                    month: "numeric",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {activeIndex !== null && activeItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={closeLightbox}
          role="dialog"
          aria-modal="true"
          aria-label="凭证大图预览"
        >
          <div
            className="relative max-h-[90vh] max-w-3xl"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={closeLightbox}
              className="absolute -top-10 right-0 rounded-lg bg-white/90 px-3 py-1 text-sm text-gray-700"
            >
              关闭
            </button>
            {activeSrc ? (
              <img
                src={activeSrc}
                alt={`凭证 ${activeIndex + 1}`}
                className="max-h-[85vh] max-w-full rounded-lg object-contain"
              />
            ) : (
              <div className="rounded-lg bg-white px-8 py-12 text-center text-sm text-gray-600">
                {isMockEvidenceUrl(activeItem.image_url)
                  ? "这是演示工单的占位凭证，无真实图片文件。"
                  : "该凭证链接无效或图片已不可用。"}
              </div>
            )}
            <p className="mt-2 text-center text-xs text-white/80">
              上传于 {new Date(activeItem.uploaded_at).toLocaleString()}
              {items.length > 1 && ` · ${activeIndex + 1} / ${items.length}`}
            </p>
            {items.length > 1 && (
              <div className="mt-3 flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((current) =>
                      current === null ? null : (current - 1 + items.length) % items.length
                    )
                  }
                  className="rounded-lg bg-white/90 px-3 py-1 text-sm text-gray-700"
                >
                  上一张
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((current) =>
                      current === null ? null : (current + 1) % items.length
                    )
                  }
                  className="rounded-lg bg-white/90 px-3 py-1 text-sm text-gray-700"
                >
                  下一张
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
