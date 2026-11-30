import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, Video, VideoOff, CheckCircle2, AlertCircle } from 'lucide-react';

interface LiveCameraCaptureProps {
  onCapture: (imageDataUrl: string) => void;
  capturedUrl?: string;
  compact?: boolean;
  captureButtonLabel?: string;
  onCancel?: () => void;
}

export const LiveCameraCapture: React.FC<LiveCameraCaptureProps> = ({
  onCapture,
  capturedUrl,
  compact = false,
  captureButtonLabel = 'Capture Real-Time Photo',
  onCancel,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopStream();
    };
  }, [stopStream]);

  const startCamera = async (mode: 'user' | 'environment' = facingMode) => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Real-time camera capture requires a modern browser with camera access (HTTPS or localhost).');
      return;
    }
    setStarting(true);
    setCameraError(null);
    stopStream();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: mode,
          width: { ideal: 480 },
          height: { ideal: 480 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {
            // autoplay muted usually starts automatically
          });
        }
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Camera permission was denied or no camera device was detected.';
      setCameraError(msg);
      stopStream();
    } finally {
      setStarting(false);
    }
  };

  const handleToggleFacing = async () => {
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    if (cameraActive) {
      await startCamera(next);
    }
  };

  const handleTakeSnapshot = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Camera stream is not ready yet. Wait a second and try again.');
      return;
    }
    const size = 220;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const side = Math.min(vw, vh);
    const sx = (vw - side) / 2;
    const sy = (vh - side) / 2;

    if (facingMode === 'user') {
      ctx.translate(size, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, sx, sy, side, side, 0, 0, size, size);

    let dataUrl = canvas.toDataURL('image/jpeg', 0.68);
    if (dataUrl.length > 38000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.5);
    }
    onCapture(dataUrl);
    stopStream();
  };

  return (
    <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] p-3 space-y-2.5 text-xs">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 font-semibold text-stone-800 dark:text-stone-200">
          <Camera className="w-3.5 h-3.5 text-[#B88B1E] dark:text-[#D4AF37]" />
          <span>Real-Time Live Camera Portrait</span>
        </div>
        <div className="flex items-center gap-1.5">
          {cameraActive && (
            <button
              type="button"
              onClick={handleToggleFacing}
              className="px-2 py-1 rounded border border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 inline-flex items-center gap-1"
              title="Switch camera"
            >
              <RefreshCw className="w-3 h-3" />
              Flip
            </button>
          )}
          {onCancel && (
            <button
              type="button"
              onClick={() => {
                stopStream();
                onCancel();
              }}
              className="px-2 py-1 rounded border border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300"
            >
              Close
            </button>
          )}
        </div>
      </div>

      {cameraActive ? (
        <div className="space-y-2">
          <div
            className={`relative mx-auto overflow-hidden rounded-xl border-2 border-[#B88B1E] dark:border-[#D4AF37] bg-black ${
              compact ? 'w-40 h-40' : 'w-52 h-52'
            }`}
          >
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${facingMode === 'user' ? '-scale-x-100' : ''}`}
            />
            <span className="absolute top-2 start-2 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold">
              LIVE
            </span>
          </div>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={handleTakeSnapshot}
              className="px-3.5 py-1.5 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold inline-flex items-center gap-1.5"
            >
              <Camera className="w-3.5 h-3.5" />
              {captureButtonLabel}
            </button>
            <button
              type="button"
              onClick={stopStream}
              className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 inline-flex items-center gap-1"
            >
              <VideoOff className="w-3.5 h-3.5" />
              Stop Camera
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          {capturedUrl && (
            <img
              src={capturedUrl}
              alt="Captured portrait preview"
              className="w-14 h-14 rounded-full object-cover border border-[#B88B1E] dark:border-[#D4AF37] shrink-0"
            />
          )}
          <div className="flex-1 space-y-1.5">
            <button
              type="button"
              disabled={starting}
              onClick={() => startCamera(facingMode)}
              className="px-3 py-1.5 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Video className="w-3.5 h-3.5" />
              {starting
                ? 'Opening Camera...'
                : capturedUrl
                  ? 'Retake / Add New Live Photo'
                  : 'Open Live Camera'}
            </button>
            {capturedUrl && capturedUrl.startsWith('data:image/') && (
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 ms-2">
                <CheckCircle2 className="w-3 h-3" />
                Live snapshot ready
              </p>
            )}
            <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">
              Photos are captured directly from your camera in real time and saved to your verifiable Picture Log History.
            </p>
          </div>
        </div>
      )}

      {cameraError && (
        <p className="text-[11px] text-rose-700 dark:text-rose-400 flex items-start gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{cameraError}</span>
        </p>
      )}
    </div>
  );
};
