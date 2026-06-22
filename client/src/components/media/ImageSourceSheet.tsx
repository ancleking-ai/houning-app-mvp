interface ImageSourceSheetProps {
  open: boolean;
  onClose: () => void;
  onCamera: () => void;
  onAlbum: () => void;
}

export default function ImageSourceSheet({
  open,
  onClose,
  onCamera,
  onAlbum,
}: ImageSourceSheetProps) {
  if (!open) {
    return null;
  }

  return (
    <div className="image-source-sheet-root" role="presentation" onClick={onClose}>
      <div
        className="image-source-sheet-panel"
        role="dialog"
        aria-label="选择图片来源"
        onClick={(event) => event.stopPropagation()}
      >
        <button type="button" className="image-source-sheet-item" onClick={onCamera}>
          拍照
        </button>
        <button type="button" className="image-source-sheet-item" onClick={onAlbum}>
          从相册选择
        </button>
        <button type="button" className="image-source-sheet-cancel" onClick={onClose}>
          取消
        </button>
      </div>
    </div>
  );
}

export function isCameraCaptureSupported(): boolean {
  return Boolean(
    typeof navigator !== "undefined" &&
      navigator.mediaDevices?.getUserMedia
  );
}
