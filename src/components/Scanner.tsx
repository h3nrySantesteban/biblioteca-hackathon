import { useEffect, useRef } from "react";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { BarcodeFormat, DecodeHintType } from "@zxing/library";

interface Props {
  /** Se llama con cada código leído; el padre decide si es un ISBN válido. */
  onDetected: (text: string) => void;
  onError: (message: string) => void;
}

function describeError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError") return "Permitime usar la cámara para escanear.";
  if (name === "NotFoundError") return "No encontré ninguna cámara en este dispositivo.";
  if (name === "NotReadableError") return "La cámara está siendo usada por otra aplicación.";
  if (!window.isSecureContext) return "La cámara solo funciona en HTTPS o en localhost.";
  return "No se pudo iniciar la cámara.";
}

export function Scanner({ onDetected, onError }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  // Callbacks en refs para no reiniciar la cámara si el padre se vuelve a renderizar.
  const detected = useRef(onDetected);
  const failed = useRef(onError);
  detected.current = onDetected;
  failed.current = onError;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    // Los libros llevan EAN-13 (ISBN-13 empieza con 978/979).
    const hints = new Map<DecodeHintType, unknown>([
      [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13]],
      [DecodeHintType.TRY_HARDER, true],
    ]);
    const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 120 });

    let cancelled = false;
    let stop: (() => void) | undefined;

    reader
      .decodeFromConstraints(
        {
          // Más resolución = el código se lee bien aunque el libro esté lejos del lente.
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
            // @ts-expect-error: focusMode no está en los tipos de TS pero Safari/Chrome lo aceptan.
            focusMode: { ideal: "continuous" },
          },
          audio: false,
        },
        video,
        (result) => {
          if (result) detected.current(result.getText());
        },
      )
      .then((controls) => {
        if (cancelled) {
          controls.stop();
          return;
        }
        stop = () => controls.stop();
        // Si el navegador lo permite, enfoque continuo y un poco de zoom (ayuda a enfocar más cerca).
        const track = (video.srcObject as MediaStream | null)?.getVideoTracks()[0];
        const caps = track?.getCapabilities?.() as Record<string, any> | undefined;
        const advanced: Record<string, unknown> = {};
        if (caps?.focusMode?.includes?.("continuous")) advanced.focusMode = "continuous";
        if (caps?.zoom) advanced.zoom = Math.min(caps.zoom.max, Math.max(caps.zoom.min, 1.5));
        if (Object.keys(advanced).length) track?.applyConstraints({ advanced: [advanced] } as MediaTrackConstraints).catch(() => {});
      })
      .catch((e) => {
        if (!cancelled) failed.current(describeError(e));
      });

    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);

  return (
    <div className="scanner">
      <video ref={videoRef} muted playsInline />
      <div className="scanner-guide" aria-hidden="true" />
    </div>
  );
}
