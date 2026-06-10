"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  FaceDetector,
  FilesetResolver,
} from "@mediapipe/tasks-vision";
import type { DetectedFace, FaceBoundingBox } from "@/types";

const MAX_VISIBLE_FACES = 4;

interface UseFaceDetectionOptions {
  enabled?: boolean;
  minConfidence?: number;
  detectionIntervalMs?: number;
}

interface UseFaceDetectionReturn {
  faces: DetectedFace[];
  isReady: boolean;
  isDetecting: boolean;
  error: string | null;
  startDetection: (video: HTMLVideoElement) => void;
  stopDetection: () => void;
  detectOnce: (source: HTMLVideoElement | HTMLCanvasElement | HTMLImageElement) => Promise<DetectedFace[]>;
}

function assignLabels(faces: DetectedFace[]): DetectedFace[] {
  if (faces.length === 0) return faces;

  if (faces.length === 1) {
    return [{ ...faces[0], label: "Center" }];
  }

  if (faces.length === 2) {
    const sorted = [...faces].sort((a, b) => a.boundingBox.x - b.boundingBox.x);
    const xDiff = Math.abs(sorted[0].boundingBox.x - sorted[1].boundingBox.x);
    const yDiff = Math.abs(sorted[0].boundingBox.y - sorted[1].boundingBox.y);

    if (yDiff > xDiff) {
      const vertSorted = [...faces].sort((a, b) => a.boundingBox.y - b.boundingBox.y);
      return [
        { ...vertSorted[0], label: "Top" },
        { ...vertSorted[1], label: "Bottom" },
      ];
    }
    return [
      { ...sorted[0], label: "Left" },
      { ...sorted[1], label: "Right" },
    ];
  }

  if (faces.length === 3) {
    const ySpread = Math.max(...faces.map((f) => f.boundingBox.y)) -
      Math.min(...faces.map((f) => f.boundingBox.y));
    const xSpread = Math.max(...faces.map((f) => f.boundingBox.x)) -
      Math.min(...faces.map((f) => f.boundingBox.x));

    if (ySpread > xSpread * 0.5) {
      const sortedByY = [...faces].sort((a, b) => a.boundingBox.y - b.boundingBox.y);
      if (
        Math.abs(sortedByY[0].boundingBox.y - sortedByY[1].boundingBox.y) <
        Math.abs(sortedByY[1].boundingBox.y - sortedByY[2].boundingBox.y)
      ) {
        const topRow = [sortedByY[0], sortedByY[1]].sort(
          (a, b) => a.boundingBox.x - b.boundingBox.x
        );
        return [
          { ...topRow[0], label: "Top-Left" },
          { ...topRow[1], label: "Top-Right" },
          { ...sortedByY[2], label: "Bottom" },
        ];
      }
      const bottomRow = [sortedByY[1], sortedByY[2]].sort(
        (a, b) => a.boundingBox.x - b.boundingBox.x
      );
      return [
        { ...sortedByY[0], label: "Top" },
        { ...bottomRow[0], label: "Bottom-Left" },
        { ...bottomRow[1], label: "Bottom-Right" },
      ];
    }
    const sorted = [...faces].sort((a, b) => a.boundingBox.x - b.boundingBox.x);
    return [
      { ...sorted[0], label: "Left" },
      { ...sorted[1], label: "Center" },
      { ...sorted[2], label: "Right" },
    ];
  }

  // 4 faces: grid arrangement
  const sorted = [...faces].sort((a, b) => a.boundingBox.y - b.boundingBox.y);
  const topRow = [sorted[0], sorted[1]].sort(
    (a, b) => a.boundingBox.x - b.boundingBox.x
  );
  const bottomRow = [sorted[2], sorted[3]].sort(
    (a, b) => a.boundingBox.x - b.boundingBox.x
  );

  return [
    { ...topRow[0], label: "Top-Left" },
    { ...topRow[1], label: "Top-Right" },
    { ...bottomRow[0], label: "Bottom-Left" },
    { ...bottomRow[1], label: "Bottom-Right" },
  ];
}

function selectLargestFaces(
  faces: DetectedFace[],
  maxCount: number
): DetectedFace[] {
  return [...faces]
    .sort((a, b) => b.area - a.area)
    .slice(0, maxCount)
    .map((face, idx) => ({ ...face, index: idx }));
}

export function useFaceDetection(
  options: UseFaceDetectionOptions = {}
): UseFaceDetectionReturn {
  const {
    enabled = true,
    minConfidence = 0.5,
    detectionIntervalMs = 66,
  } = options;

  const detectorRef = useRef<FaceDetector | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const lastDetectionTimeRef = useRef<number>(0);
  const videoElementRef = useRef<HTMLVideoElement | null>(null);

  const [faces, setFaces] = useState<DetectedFace[]>([]);
  const [isReady, setIsReady] = useState(false);
  const [isDetecting, setIsDetecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Initialize MediaPipe Face Detector
  useEffect(() => {
    let cancelled = false;

    async function initDetector() {
      try {
        // Prefer local WASM files, fall back to CDN
        let vision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>;
        try {
          vision = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
        } catch {
          vision = await FilesetResolver.forVisionTasks(
            "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
          );
        }

        if (cancelled) return;

        const detector = await FaceDetector.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          minDetectionConfidence: minConfidence,
        });

        if (cancelled) {
          detector.close();
          return;
        }

        detectorRef.current = detector;
        setIsReady(true);
      } catch (err) {
        if (!cancelled) {
          console.error("Failed to initialize face detector:", err);
          setError(
            err instanceof Error
              ? `Face detection init failed: ${err.message}`
              : "Failed to initialize face detection."
          );
        }
      }
    }

    initDetector();

    return () => {
      cancelled = true;
      if (detectorRef.current) {
        detectorRef.current.close();
        detectorRef.current = null;
      }
    };
  }, [minConfidence]);

  const processDetections = useCallback(
    (
      detections: { boundingBox?: { originX: number; originY: number; width: number; height: number } }[],
      sourceWidth: number,
      sourceHeight: number
    ): DetectedFace[] => {
      const rawFaces: DetectedFace[] = detections
        .filter((d) => d.boundingBox != null)
        .map((d, idx) => {
          const bb = d.boundingBox!;
          const normalizedBox: FaceBoundingBox = {
            x: bb.originX / sourceWidth,
            y: bb.originY / sourceHeight,
            width: bb.width / sourceWidth,
            height: bb.height / sourceHeight,
          };
          return {
            index: idx,
            boundingBox: normalizedBox,
            area: normalizedBox.width * normalizedBox.height,
            label: "",
          };
        });

      const selectedFaces = selectLargestFaces(rawFaces, MAX_VISIBLE_FACES);
      return assignLabels(selectedFaces);
    },
    []
  );

  // Use a ref to hold the loop function so it can reference itself without
  // triggering the react-hooks/immutability rule on self-referential useCallback.
  const runDetectionLoopRef = useRef<() => void>(() => {});

  useEffect(() => {
    runDetectionLoopRef.current = () => {
      const detector = detectorRef.current;
      const video = videoElementRef.current;

      if (!detector || !video || video.readyState < 2) {
        animationFrameRef.current = requestAnimationFrame(runDetectionLoopRef.current);
        return;
      }

      const now = performance.now();
      if (now - lastDetectionTimeRef.current >= detectionIntervalMs) {
        lastDetectionTimeRef.current = now;

        try {
          const result = detector.detectForVideo(video, now);
          const detected = processDetections(
            result.detections,
            video.videoWidth,
            video.videoHeight
          );
          setFaces(detected);
        } catch (err) {
          console.warn("Face detection frame error:", err);
        }
      }

      animationFrameRef.current = requestAnimationFrame(runDetectionLoopRef.current);
    };
  }, [detectionIntervalMs, processDetections]);

  const startDetection = useCallback(
    (video: HTMLVideoElement) => {
      videoElementRef.current = video;
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      setIsDetecting(true);
      animationFrameRef.current = requestAnimationFrame(runDetectionLoopRef.current);
    },
    []
  );

  const stopDetection = useCallback(() => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    setIsDetecting(false);
    setFaces([]);
    videoElementRef.current = null;
  }, []);

  const detectOnce = useCallback(
    async (
      source: HTMLVideoElement | HTMLCanvasElement | HTMLImageElement
    ): Promise<DetectedFace[]> => {
      const detector = detectorRef.current;
      if (!detector) return [];

      try {
        const result = detector.detect(source as HTMLImageElement);

        let sourceWidth: number;
        let sourceHeight: number;
        if (source instanceof HTMLVideoElement) {
          sourceWidth = source.videoWidth;
          sourceHeight = source.videoHeight;
        } else if (source instanceof HTMLCanvasElement) {
          sourceWidth = source.width;
          sourceHeight = source.height;
        } else {
          sourceWidth = source.naturalWidth;
          sourceHeight = source.naturalHeight;
        }

        return processDetections(result.detections, sourceWidth, sourceHeight);
      } catch (err) {
        console.error("Single face detection failed:", err);
        return [];
      }
    },
    [processDetections]
  );

  useEffect(() => {
    if (!enabled || !isReady) {
      if (isDetecting) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- stopping external detection loop
        stopDetection();
      }
      return;
    }

    if (videoElementRef.current && !isDetecting) {
      startDetection(videoElementRef.current);
    }
  }, [enabled, isReady, isDetecting, startDetection, stopDetection]);

  useEffect(() => {
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, []);

  return {
    faces,
    isReady,
    isDetecting,
    error,
    startDetection,
    stopDetection,
    detectOnce,
  };
}
