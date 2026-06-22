import { useCallback, useEffect, useRef, useState } from "react";

interface CameraCaptureModalProps {
  open: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
}

const MAX_EDGE = 1600;

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

export default function CameraCaptureModal({
  open,
  onClose,
  onCapture,
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const releaseCamera = useCallback(() => {
    stopStream(streamRef.current);
    streamRef.current = null;
    setReady(false);
  }, []);

  useEffect(() => {
    if (!open) {
      releaseCamera();
      setError(null);
      return;
    }

    let cancelled = false;

    void (async () => {
      setError(null);
      setReady(false);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 1280 },
          },
          audio: false,
        });
        if (cancelled) {
          stopStream(stream);
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
          setReady(true);
        }
      } catch (err) {
        if (!cancelled) {
          const name = err instanceof Error ? err.name : "";
          if (name === "NotAllowedError" || name === "PermissionDeniedError") {
            setError("请允许使用相机权限后再拍照");
          } else if (name === "NotFoundError") {
            setError("未检测到可用相机");
          } else {
            setError(err instanceof Error ? err.message : "无法打开相机");
          }
        }
      }
    })();

    return () => {
      cancelled = true;
      releaseCamera();
    };
  }, [open, releaseCamera]);

  const handleClose = () => {
    releaseCamera();
    onClose();
  };

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || !ready) {
      return;
    }

    let width = video.videoWidth;
    let height = video.videoHeight;
    if (!width || !height) {
      return;
    }

    const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
    width = Math.round(width * scale);
    height = Math.round(height * scale);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }
    ctx.drawImage(video, 0, 0, width, height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError("拍照失败，请重试");
          return;
        }
        const file = new File([blob], `plaza-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        onCapture(file);
        handleClose();
      },
      "image/jpeg",
      0.88
    );
  };

  if (!open) {
    return null;
  }

  return (
    <div className="camera-capture-root" role="presentation">
      <div className="camera-capture-header">
        <button type="button" className="camera-capture-close" onClick={handleClose}>
          关闭
        </button>
        <span className="camera-capture-title">拍照</span>
        <span className="w-12" aria-hidden />
      </div>

      <div className="camera-capture-preview-wrap">
        {error ? (
          <p className="camera-capture-error">{error}</p>
        ) : (
          <video
            ref={videoRef}
            className="camera-capture-video"
            playsInline
            muted
            autoPlay
          />
        )}
      </div>

      <div className="camera-capture-footer">
        <button
          type="button"
          className="camera-capture-shutter"
          disabled={!ready || Boolean(error)}
          aria-label="拍摄"
          onClick={handleCapture}
        />
      </div>
    </div>
  );
}
