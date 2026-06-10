"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useCamera } from "@/hooks/use-camera";
import { useFaceDetection } from "@/hooks/use-face-detection";
import { useAppStore } from "@/stores/app-store";
import { FaceOverlay } from "./face-overlay";
import { CameraControls } from "./camera-controls";
import { CaptureReview } from "./capture-review";
import { cn } from "@/lib/utils";
import type { AdjustableFaceBox } from "@/types";

type CameraMode = "live" | "review";

export function CameraView() {
  const [mode, setMode] = useState<CameraMode>("live");
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  const cameraSettings = useAppStore((s) => s.cameraSettings);
  const capturedPhotoData = useAppStore((s) => s.capturedPhotoData);
  const setCapturedPhotoData = useAppStore((s) => s.setCapturedPhotoData);
  const setCapturedPhoto = useAppStore((s) => s.setCapturedPhoto);
  const setDetectedFaces = useAppStore((s) => s.setDetectedFaces);
  const setAdjustableFaceBoxes = useAppStore((s) => s.setAdjustableFaceBoxes);
  const setFaceAssignments = useAppStore((s) => s.setFaceAssignments);
  const countdownActive = useAppStore((s) => s.countdownActive);
  const countdownRemaining = useAppStore((s) => s.countdownRemaining);

  const {
    videoRef,
    isStreaming,
    error: cameraError,
    startCamera,
    stopCamera,
    switchCamera,
    capturePhoto,
    hasMultipleCameras,
  } = useCamera({ autoStart: true });

  const {
    faces,
    isReady: faceDetectorReady,
    isDetecting,
    error: detectionError,
    startDetection,
    stopDetection,
    detectOnce,
  } = useFaceDetection({
    enabled: mode === "live",
    detectionIntervalMs: 66, // ~15 FPS
  });

  // Measure container
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  // Start face detection when video is streaming and detector is ready
  useEffect(() => {
    if (isStreaming && faceDetectorReady && videoRef.current && mode === "live") {
      startDetection(videoRef.current);
    }
    return () => {
      if (mode !== "live") {
        stopDetection();
      }
    };
  }, [isStreaming, faceDetectorReady, mode, startDetection, stopDetection, videoRef]);

  // Sync detected faces to store
  useEffect(() => {
    setDetectedFaces(faces);
  }, [faces, setDetectedFaces]);

  // Handle photo capture
  const handleCapture = useCallback(async () => {
    const photo = capturePhoto();
    if (!photo) return;

    // Stop live detection
    stopDetection();

    // Run a thorough single-pass detection on the captured image
    const img = new Image();
    img.src = photo.dataUrl;
    await new Promise<void>((resolve) => {
      img.onload = () => resolve();
      img.onerror = () => resolve();
    });

    const detectedFaces = await detectOnce(img);

    // Convert detected faces to adjustable face boxes
    const adjustableBoxes: AdjustableFaceBox[] = detectedFaces.map((face) => ({
      faceIndex: face.index,
      boundingBox: { ...face.boundingBox },
      isSelected: false,
      label: face.label,
    }));

    setAdjustableFaceBoxes(adjustableBoxes);

    // Initialize face assignments with empty NFT slots
    setFaceAssignments(
      detectedFaces.map((face) => ({
        faceIndex: face.index,
        nft: null,
        overlayMode: "full_overlay" as const,
      }))
    );

    setMode("review");
  }, [capturePhoto, stopDetection, detectOnce, setAdjustableFaceBoxes, setFaceAssignments]);

  // Handle retake
  const handleRetake = useCallback(() => {
    setCapturedPhotoData(null);
    setCapturedPhoto(null);
    setAdjustableFaceBoxes([]);
    setFaceAssignments([]);
    setDetectedFaces([]);
    setMode("live");
    startCamera();
  }, [
    setCapturedPhotoData,
    setCapturedPhoto,
    setAdjustableFaceBoxes,
    setFaceAssignments,
    setDetectedFaces,
    startCamera,
  ]);

  // Handle accept (proceed to NFT assignment)
  const handleAccept = useCallback(() => {
    // The face assignments and captured photo are already in the store.
    // Navigation to the assignment UI would happen here.
    // For now, this is a placeholder that can be wired up in a later plan.
    console.log("Proceeding to NFT assignment with", capturedPhotoData, useAppStore.getState().adjustableFaceBoxes);
  }, [capturedPhotoData]);

  // Grid overlay component
  const GridOverlayElement = cameraSettings.gridEnabled && mode === "live" ? (
    <div className="pointer-events-none absolute inset-0 z-10">
      {/* Vertical lines */}
      <div className="absolute left-1/3 top-0 h-full w-px bg-white/30" />
      <div className="absolute left-2/3 top-0 h-full w-px bg-white/30" />
      {/* Horizontal lines */}
      <div className="absolute left-0 top-1/3 h-px w-full bg-white/30" />
      <div className="absolute left-0 top-2/3 h-px w-full bg-white/30" />
    </div>
  ) : null;

  // Countdown overlay
  const CountdownOverlay = countdownActive ? (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
      <div className="flex h-32 w-32 items-center justify-center rounded-full bg-black/60 backdrop-blur-sm">
        <span className="text-6xl font-bold text-white">{countdownRemaining}</span>
      </div>
    </div>
  ) : null;

  if (mode === "review") {
    return (
      <div className="flex flex-col gap-4 p-4">
        <CaptureReview onAccept={handleAccept} onRetake={handleRetake} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {/* Error messages */}
      {(cameraError || detectionError) && (
        <div className="mx-4 rounded-lg bg-red-500/10 px-4 py-3 text-sm text-red-400">
          {cameraError || detectionError}
        </div>
      )}

      {/* Camera viewport */}
      <div
        ref={containerRef}
        className="relative mx-auto w-full max-w-lg overflow-hidden rounded-2xl bg-black"
        style={{ aspectRatio: "3 / 4" }}
      >
        {/* Video element */}
        <video
          ref={videoRef}
          className={cn(
            "block h-full w-full object-cover",
            cameraSettings.facing === "user" && "-scale-x-100"
          )}
          autoPlay
          playsInline
          muted
        />

        {/* Face detection overlay */}
        {faces.length > 0 && containerSize.width > 0 && (
          <FaceOverlay
            faces={faces}
            containerWidth={containerSize.width}
            containerHeight={containerSize.height}
            isMirrored={cameraSettings.facing === "user"}
          />
        )}

        {/* Grid overlay */}
        {GridOverlayElement}

        {/* Countdown overlay */}
        {CountdownOverlay}

        {/* Face detector loading indicator */}
        {!faceDetectorReady && isStreaming && (
          <div className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2 rounded-full bg-black/60 px-4 py-2 text-xs text-white/80 backdrop-blur-sm">
            Loading face detection...
          </div>
        )}

        {/* No camera / permission denied placeholder */}
        {!isStreaming && !cameraError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black">
            <div className="text-white/40">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="h-16 w-16">
                <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
                <circle cx="12" cy="13" r="3" />
              </svg>
            </div>
            <button
              type="button"
              onClick={startCamera}
              className="rounded-full bg-primary px-6 py-2 text-sm font-medium text-primary-foreground"
            >
              Start Camera
            </button>
          </div>
        )}
      </div>

      {/* Camera controls */}
      <CameraControls
        onCapture={handleCapture}
        onSwitchCamera={switchCamera}
        hasMultipleCameras={hasMultipleCameras}
        isStreaming={isStreaming}
        faceCount={faces.length}
      />
    </div>
  );
}
