"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAppStore } from "@/stores/app-store";
import type {
  CameraFacing,
  CapturedPhoto,
  PhotoResolution,
} from "@/types";

interface UseCameraOptions {
  autoStart?: boolean;
}

interface UseCameraReturn {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  isStreaming: boolean;
  error: string | null;
  startCamera: () => Promise<void>;
  stopCamera: () => void;
  switchCamera: () => Promise<void>;
  capturePhoto: () => CapturedPhoto | null;
  hasMultipleCameras: boolean;
  stream: MediaStream | null;
}

function getResolutionConstraints(resolution: PhotoResolution): {
  width: { ideal: number };
  height: { ideal: number };
} {
  switch (resolution) {
    case "high":
      return { width: { ideal: 3840 }, height: { ideal: 2160 } };
    case "standard":
    default:
      return { width: { ideal: 1920 }, height: { ideal: 1080 } };
  }
}

export function useCamera(options: UseCameraOptions = {}): UseCameraReturn {
  const { autoStart = true } = options;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);

  const cameraSettings = useAppStore((s) => s.cameraSettings);
  const setCameraFacing = useAppStore((s) => s.setCameraFacing);
  const setCapturedPhotoData = useAppStore((s) => s.setCapturedPhotoData);
  const setCapturedPhoto = useAppStore((s) => s.setCapturedPhoto);

  useEffect(() => {
    async function checkCameras() {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoDevices = devices.filter((d) => d.kind === "videoinput");
        setHasMultipleCameras(videoDevices.length > 1);
      } catch {
        setHasMultipleCameras(false);
      }
    }
    checkCameras();
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsStreaming(false);
    setStream(null);
  }, []);

  const startCamera = useCallback(async () => {
    setError(null);

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
    }

    try {
      const { width, height } = getResolutionConstraints(cameraSettings.resolution);

      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: cameraSettings.facing,
          width,
          height,
        },
        audio: false,
      };

      const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = mediaStream;
      setStream(mediaStream);

      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        await videoRef.current.play();
      }

      const videoTrack = mediaStream.getVideoTracks()[0];
      if (videoTrack && cameraSettings.flashEnabled) {
        try {
          const capabilities = videoTrack.getCapabilities() as MediaTrackCapabilities & {
            torch?: boolean;
          };
          if (capabilities.torch) {
            await videoTrack.applyConstraints({
              advanced: [{ torch: true } as MediaTrackConstraintSet],
            } as MediaTrackConstraints);
          }
        } catch {
          // Torch not supported
        }
      }

      setIsStreaming(true);
    } catch (err) {
      const message =
        err instanceof DOMException
          ? err.name === "NotAllowedError"
            ? "Camera access denied. Please allow camera permissions in your browser settings."
            : err.name === "NotFoundError"
              ? "No camera found on this device."
              : err.name === "NotReadableError"
                ? "Camera is already in use by another application."
                : `Camera error: ${err.message}`
          : "Failed to access camera.";
      setError(message);
      setIsStreaming(false);
    }
  }, [cameraSettings.facing, cameraSettings.resolution, cameraSettings.flashEnabled]);

  const switchCamera = useCallback(async () => {
    const newFacing: CameraFacing =
      cameraSettings.facing === "user" ? "environment" : "user";
    setCameraFacing(newFacing);
  }, [cameraSettings.facing, setCameraFacing]);

  const capturePhoto = useCallback((): CapturedPhoto | null => {
    const video = videoRef.current;
    if (!video || !isStreaming) return null;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    if (cameraSettings.facing === "user") {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);

    const photo: CapturedPhoto = {
      dataUrl,
      width: canvas.width,
      height: canvas.height,
      timestamp: Date.now(),
    };

    setCapturedPhotoData(photo);
    setCapturedPhoto(dataUrl);

    return photo;
  }, [isStreaming, cameraSettings.facing, setCapturedPhotoData, setCapturedPhoto]);

  // Auto-start camera on mount — startCamera interacts with external getUserMedia API
  useEffect(() => {
    if (autoStart) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing with external camera API
      startCamera();
    }
    return () => {
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Restart camera when facing or resolution changes
  const initialMount = useRef(true);
  useEffect(() => {
    if (initialMount.current) {
      initialMount.current = false;
      return;
    }
    if (isStreaming) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restarting external camera stream on settings change
      startCamera();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraSettings.facing, cameraSettings.resolution]);

  // Update torch when flash setting changes
  useEffect(() => {
    if (!streamRef.current) return;
    const videoTrack = streamRef.current.getVideoTracks()[0];
    if (!videoTrack) return;

    try {
      const capabilities = videoTrack.getCapabilities() as MediaTrackCapabilities & {
        torch?: boolean;
      };
      if (capabilities.torch) {
        videoTrack.applyConstraints({
          advanced: [
            { torch: cameraSettings.flashEnabled } as MediaTrackConstraintSet,
          ],
        } as MediaTrackConstraints);
      }
    } catch {
      // Torch not supported
    }
  }, [cameraSettings.flashEnabled]);

  return {
    videoRef,
    isStreaming,
    error,
    startCamera,
    stopCamera,
    switchCamera,
    capturePhoto,
    hasMultipleCameras,
    stream,
  };
}
