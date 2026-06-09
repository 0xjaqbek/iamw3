# Plan 3: Camera & Live Preview

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement full camera functionality with live face detection, NFT thumbnail preview over detected faces, photo capture, and post-capture face box adjustment.

**Architecture:** The camera system is built as composable React hooks (`useCamera` for device access/capture, `useFaceDetection` for MediaPipe integration) consumed by presentational components. A `<video>` element streams the camera feed while a synchronized `<canvas>` overlay renders face bounding boxes and NFT thumbnails at 15-20 FPS using `requestAnimationFrame`. Post-capture mode freezes the frame and switches to a review UI with draggable/resizable face boxes.

**Tech Stack:** `@mediapipe/tasks-vision` (FaceDetector), getUserMedia API, Canvas 2D, Zustand, React hooks, shadcn/ui, Tailwind CSS v4

---

## File Structure

```
src/
├── hooks/
│   ├── use-camera.ts                  # CREATE - camera access, switching, resolution, capture
│   └── use-face-detection.ts          # CREATE - MediaPipe Face Detection integration
├── components/
│   └── camera/
│       ├── camera-view.tsx            # CREATE - main camera component (video + canvas overlay)
│       ├── camera-controls.tsx        # CREATE - shutter, flash, switch, timer, grid, resolution
│       ├── face-overlay.tsx           # CREATE - bounding boxes + NFT thumbnail rendering
│       └── capture-review.tsx         # CREATE - post-capture review with adjustable face boxes
├── app/
│   └── camera/
│       └── page.tsx                   # MODIFY - wire up camera components
├── stores/
│   └── app-store.ts                   # MODIFY - add camera settings state
└── types/
    └── index.ts                       # MODIFY - add camera-specific types
```

---

### Task 1: Install MediaPipe and Add Camera Types

**Files:**
- Modify: `src/types/index.ts`
- Modify: `package.json` (via npm install)

- [ ] **Step 1: Install MediaPipe tasks-vision**

Run:
```bash
npm i @mediapipe/tasks-vision
```

Expected: Package installed. `@mediapipe/tasks-vision` appears in `package.json` dependencies.

- [ ] **Step 2: Add camera and face detection types to shared types**

Update `src/types/index.ts` -- append the following types after the existing types (keep all existing types intact):

```ts
// --- Camera & Face Detection Types (Plan 3) ---

export type CameraFacing = "user" | "environment";

export type TimerDuration = 0 | 3 | 5 | 10;

export type PhotoResolution = "standard" | "high";

export interface CameraSettings {
  facing: CameraFacing;
  flashEnabled: boolean;
  gridEnabled: boolean;
  timerDuration: TimerDuration;
  resolution: PhotoResolution;
}

export interface FaceBoundingBox {
  /** Normalized x coordinate of the top-left corner (0-1 relative to image width) */
  x: number;
  /** Normalized y coordinate of the top-left corner (0-1 relative to image height) */
  y: number;
  /** Normalized width (0-1 relative to image width) */
  width: number;
  /** Normalized height (0-1 relative to image height) */
  height: number;
}

export interface DetectedFace {
  /** Index of this face in the current detection results */
  index: number;
  /** Bounding box in normalized coordinates (0-1) */
  boundingBox: FaceBoundingBox;
  /** Area of the bounding box (width * height), used for sorting by size */
  area: number;
  /** Positional label assigned after sorting: "Left", "Right", "Top-Left", etc. */
  label: string;
}

export interface CapturedPhoto {
  /** Base64 data URL of the captured image */
  dataUrl: string;
  /** Width in pixels */
  width: number;
  /** Height in pixels */
  height: number;
  /** Timestamp of capture */
  timestamp: number;
}

export interface AdjustableFaceBox {
  /** Links to DetectedFace.index */
  faceIndex: number;
  /** Bounding box that the user can drag/resize, in normalized coordinates */
  boundingBox: FaceBoundingBox;
  /** Whether this face box is currently selected for editing */
  isSelected: boolean;
  /** Positional label inherited from DetectedFace */
  label: string;
}
```

- [ ] **Step 3: Verify types compile**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 4: Commit**

```bash
git add package.json package-lock.json src/types/index.ts
git commit -m "feat: install MediaPipe tasks-vision and add camera/face detection types"
```

---

### Task 2: Extend Zustand Store with Camera State

**Files:**
- Modify: `src/stores/app-store.ts`

- [ ] **Step 1: Add camera state slices to the Zustand store**

Update `src/stores/app-store.ts` -- add imports for the new types and extend the store interface and implementation. The full updated file:

```ts
import { create } from "zustand";
import type {
  Chain,
  OverlayMode,
  NftItem,
  FaceAssignment,
  CameraSettings,
  CameraFacing,
  TimerDuration,
  PhotoResolution,
  DetectedFace,
  CapturedPhoto,
  AdjustableFaceBox,
} from "@/types";

interface AppState {
  // Connected wallets
  connectedWallets: { chain: Chain; address: string }[];
  addWallet: (chain: Chain, address: string) => void;
  removeWallet: (address: string) => void;

  // NFT collection
  nfts: NftItem[];
  setNfts: (nfts: NftItem[]) => void;
  addNfts: (nfts: NftItem[]) => void;
  nftsLoading: boolean;
  setNftsLoading: (loading: boolean) => void;

  // Face assignments (for current photo session)
  faceAssignments: FaceAssignment[];
  setFaceAssignments: (assignments: FaceAssignment[]) => void;
  updateFaceAssignment: (faceIndex: number, update: Partial<FaceAssignment>) => void;

  // Camera state
  capturedPhoto: string | null; // base64 data URL (legacy, kept for compatibility)
  setCapturedPhoto: (photo: string | null) => void;

  // Camera settings (Plan 3)
  cameraSettings: CameraSettings;
  setCameraFacing: (facing: CameraFacing) => void;
  toggleFlash: () => void;
  toggleGrid: () => void;
  setTimerDuration: (duration: TimerDuration) => void;
  setResolution: (resolution: PhotoResolution) => void;

  // Live face detection results (Plan 3)
  detectedFaces: DetectedFace[];
  setDetectedFaces: (faces: DetectedFace[]) => void;

  // Captured photo with metadata (Plan 3)
  capturedPhotoData: CapturedPhoto | null;
  setCapturedPhotoData: (photo: CapturedPhoto | null) => void;

  // Adjustable face boxes for post-capture editing (Plan 3)
  adjustableFaceBoxes: AdjustableFaceBox[];
  setAdjustableFaceBoxes: (boxes: AdjustableFaceBox[]) => void;
  updateAdjustableFaceBox: (faceIndex: number, update: Partial<AdjustableFaceBox>) => void;
  selectFaceBox: (faceIndex: number) => void;

  // Countdown timer state (Plan 3)
  countdownActive: boolean;
  countdownRemaining: number;
  setCountdownActive: (active: boolean) => void;
  setCountdownRemaining: (seconds: number) => void;

  // UI state
  activeTab: "camera" | "collection" | "gallery" | "profile";
  setActiveTab: (tab: AppState["activeTab"]) => void;
}

export const useAppStore = create<AppState>((set) => ({
  // Connected wallets
  connectedWallets: [],
  addWallet: (chain, address) =>
    set((s) => ({
      connectedWallets: [...s.connectedWallets, { chain, address }],
    })),
  removeWallet: (address) =>
    set((s) => ({
      connectedWallets: s.connectedWallets.filter((w) => w.address !== address),
    })),

  // NFT collection
  nfts: [],
  setNfts: (nfts) => set({ nfts }),
  addNfts: (nfts) => set((s) => ({ nfts: [...s.nfts, ...nfts] })),
  nftsLoading: false,
  setNftsLoading: (nftsLoading) => set({ nftsLoading }),

  // Face assignments
  faceAssignments: [],
  setFaceAssignments: (faceAssignments) => set({ faceAssignments }),
  updateFaceAssignment: (faceIndex, update) =>
    set((s) => ({
      faceAssignments: s.faceAssignments.map((a) =>
        a.faceIndex === faceIndex ? { ...a, ...update } : a
      ),
    })),

  // Camera state (legacy)
  capturedPhoto: null,
  setCapturedPhoto: (capturedPhoto) => set({ capturedPhoto }),

  // Camera settings (Plan 3)
  cameraSettings: {
    facing: "user",
    flashEnabled: false,
    gridEnabled: false,
    timerDuration: 0,
    resolution: "standard",
  },
  setCameraFacing: (facing) =>
    set((s) => ({
      cameraSettings: { ...s.cameraSettings, facing },
    })),
  toggleFlash: () =>
    set((s) => ({
      cameraSettings: {
        ...s.cameraSettings,
        flashEnabled: !s.cameraSettings.flashEnabled,
      },
    })),
  toggleGrid: () =>
    set((s) => ({
      cameraSettings: {
        ...s.cameraSettings,
        gridEnabled: !s.cameraSettings.gridEnabled,
      },
    })),
  setTimerDuration: (timerDuration) =>
    set((s) => ({
      cameraSettings: { ...s.cameraSettings, timerDuration },
    })),
  setResolution: (resolution) =>
    set((s) => ({
      cameraSettings: { ...s.cameraSettings, resolution },
    })),

  // Live face detection results (Plan 3)
  detectedFaces: [],
  setDetectedFaces: (detectedFaces) => set({ detectedFaces }),

  // Captured photo with metadata (Plan 3)
  capturedPhotoData: null,
  setCapturedPhotoData: (capturedPhotoData) => set({ capturedPhotoData }),

  // Adjustable face boxes (Plan 3)
  adjustableFaceBoxes: [],
  setAdjustableFaceBoxes: (adjustableFaceBoxes) => set({ adjustableFaceBoxes }),
  updateAdjustableFaceBox: (faceIndex, update) =>
    set((s) => ({
      adjustableFaceBoxes: s.adjustableFaceBoxes.map((box) =>
        box.faceIndex === faceIndex ? { ...box, ...update } : box
      ),
    })),
  selectFaceBox: (faceIndex) =>
    set((s) => ({
      adjustableFaceBoxes: s.adjustableFaceBoxes.map((box) => ({
        ...box,
        isSelected: box.faceIndex === faceIndex,
      })),
    })),

  // Countdown timer state (Plan 3)
  countdownActive: false,
  countdownRemaining: 0,
  setCountdownActive: (countdownActive) => set({ countdownActive }),
  setCountdownRemaining: (countdownRemaining) => set({ countdownRemaining }),

  // UI state
  activeTab: "camera",
  setActiveTab: (activeTab) => set({ activeTab }),
}));
```

- [ ] **Step 2: Verify store compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/stores/app-store.ts
git commit -m "feat: extend Zustand store with camera settings, face detection, and capture state"
```

---

### Task 3: Create the `useCamera` Hook

**Files:**
- Create: `src/hooks/use-camera.ts`

- [ ] **Step 1: Create the useCamera hook**

Create `src/hooks/use-camera.ts`:

```ts
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAppStore } from "@/stores/app-store";
import type {
  CameraFacing,
  CapturedPhoto,
  PhotoResolution,
} from "@/types";

interface UseCameraOptions {
  /** Automatically start the camera on mount. Default: true */
  autoStart?: boolean;
}

interface UseCameraReturn {
  /** Ref to attach to the <video> element */
  videoRef: React.RefObject<HTMLVideoElement | null>;
  /** Whether the camera stream is active */
  isStreaming: boolean;
  /** Error message if camera access failed */
  error: string | null;
  /** Start the camera stream */
  startCamera: () => Promise<void>;
  /** Stop the camera stream */
  stopCamera: () => void;
  /** Switch between front and rear camera */
  switchCamera: () => Promise<void>;
  /** Capture a photo from the current video frame */
  capturePhoto: () => CapturedPhoto | null;
  /** Whether the device has multiple cameras */
  hasMultipleCameras: boolean;
  /** The current active MediaStream (for face detection) */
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

  // Check for multiple cameras on mount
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

    // Stop any existing stream first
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

      // Apply flash (torch) if supported and enabled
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
          // Torch not supported on this device, silently ignore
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
    // The camera will restart via the useEffect that watches cameraSettings.facing
  }, [cameraSettings.facing, setCameraFacing]);

  const capturePhoto = useCallback((): CapturedPhoto | null => {
    const video = videoRef.current;
    if (!video || !isStreaming) return null;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    // Mirror the image if using front camera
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

    // Update both store fields
    setCapturedPhotoData(photo);
    setCapturedPhoto(dataUrl);

    return photo;
  }, [isStreaming, cameraSettings.facing, setCapturedPhotoData, setCapturedPhoto]);

  // Auto-start camera on mount
  useEffect(() => {
    if (autoStart) {
      startCamera();
    }
    return () => {
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Restart camera when facing or resolution changes (but not on initial mount)
  const initialMount = useRef(true);
  useEffect(() => {
    if (initialMount.current) {
      initialMount.current = false;
      return;
    }
    if (isStreaming) {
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
      // Torch not supported, silently ignore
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
```

- [ ] **Step 2: Verify hook compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/hooks/use-camera.ts
git commit -m "feat: add useCamera hook with getUserMedia, switching, flash, and capture"
```

---

### Task 4: Create the `useFaceDetection` Hook

**Files:**
- Create: `src/hooks/use-face-detection.ts`

- [ ] **Step 1: Create the useFaceDetection hook**

Create `src/hooks/use-face-detection.ts`:

```ts
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  FaceDetector,
  FilesetResolver,
} from "@mediapipe/tasks-vision";
import type { DetectedFace, FaceBoundingBox } from "@/types";

const MAX_VISIBLE_FACES = 4;

interface UseFaceDetectionOptions {
  /** Whether detection is enabled. Set to false to pause. Default: true */
  enabled?: boolean;
  /** Minimum detection confidence threshold (0-1). Default: 0.5 */
  minConfidence?: number;
  /** Target detection interval in ms. Lower = more responsive but more CPU. Default: 66 (~15 FPS) */
  detectionIntervalMs?: number;
}

interface UseFaceDetectionReturn {
  /** The detected faces (max 4, sorted by area descending) */
  faces: DetectedFace[];
  /** Whether the face detector model is loaded and ready */
  isReady: boolean;
  /** Whether detection is currently running */
  isDetecting: boolean;
  /** Error message if model loading or detection failed */
  error: string | null;
  /** Start running detection on the given video element */
  startDetection: (video: HTMLVideoElement) => void;
  /** Stop detection loop */
  stopDetection: () => void;
  /** Run a single detection pass (used for post-capture thorough scan) */
  detectOnce: (source: HTMLVideoElement | HTMLCanvasElement | HTMLImageElement) => Promise<DetectedFace[]>;
}

/**
 * Assign positional labels to faces based on their bounding box positions.
 * Labels depend on the face count (1-4) and their relative positions.
 */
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
      // Vertically arranged
      const vertSorted = [...faces].sort((a, b) => a.boundingBox.y - b.boundingBox.y);
      return [
        { ...vertSorted[0], label: "Top" },
        { ...vertSorted[1], label: "Bottom" },
      ];
    }
    // Horizontally arranged
    return [
      { ...sorted[0], label: "Left" },
      { ...sorted[1], label: "Right" },
    ];
  }

  if (faces.length === 3) {
    // Determine if triangular or row arrangement
    const avgY =
      faces.reduce((sum, f) => sum + f.boundingBox.y, 0) / faces.length;
    const ySpread = Math.max(...faces.map((f) => f.boundingBox.y)) -
      Math.min(...faces.map((f) => f.boundingBox.y));
    const xSpread = Math.max(...faces.map((f) => f.boundingBox.x)) -
      Math.min(...faces.map((f) => f.boundingBox.x));

    if (ySpread > xSpread * 0.5) {
      // Triangular arrangement: find which faces are top vs bottom
      const sortedByY = [...faces].sort((a, b) => a.boundingBox.y - b.boundingBox.y);
      // If first two are close in Y, they are the top row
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
      // Bottom two are close in Y
      const bottomRow = [sortedByY[1], sortedByY[2]].sort(
        (a, b) => a.boundingBox.x - b.boundingBox.x
      );
      return [
        { ...sortedByY[0], label: "Top" },
        { ...bottomRow[0], label: "Bottom-Left" },
        { ...bottomRow[1], label: "Bottom-Right" },
      ];
    }
    // Row arrangement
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

/**
 * Select the top N largest faces from all detections.
 * Faces are sorted by bounding box area in descending order.
 */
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
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
        );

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

  // Convert MediaPipe detection result to our DetectedFace format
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

      // Select the largest faces (up to MAX_VISIBLE_FACES)
      const selectedFaces = selectLargestFaces(rawFaces, MAX_VISIBLE_FACES);

      // Assign positional labels
      return assignLabels(selectedFaces);
    },
    []
  );

  // Detection loop using requestAnimationFrame with throttle
  const runDetectionLoop = useCallback(() => {
    const detector = detectorRef.current;
    const video = videoElementRef.current;

    if (!detector || !video || video.readyState < 2) {
      animationFrameRef.current = requestAnimationFrame(runDetectionLoop);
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
        // Detection can fail on occasional frames; log but don't crash
        console.warn("Face detection frame error:", err);
      }
    }

    animationFrameRef.current = requestAnimationFrame(runDetectionLoop);
  }, [detectionIntervalMs, processDetections]);

  const startDetection = useCallback(
    (video: HTMLVideoElement) => {
      videoElementRef.current = video;
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      setIsDetecting(true);
      animationFrameRef.current = requestAnimationFrame(runDetectionLoop);
    },
    [runDetectionLoop]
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

  // Run a single detection pass on any image/video/canvas source
  const detectOnce = useCallback(
    async (
      source: HTMLVideoElement | HTMLCanvasElement | HTMLImageElement
    ): Promise<DetectedFace[]> => {
      const detector = detectorRef.current;
      if (!detector) return [];

      try {
        // Switch to IMAGE mode for single detection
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

  // Auto-start/stop detection based on enabled prop
  useEffect(() => {
    if (!enabled || !isReady) {
      if (isDetecting) {
        stopDetection();
      }
      return;
    }

    // If enabled and we have a video element saved, restart detection
    if (videoElementRef.current && !isDetecting) {
      startDetection(videoElementRef.current);
    }
  }, [enabled, isReady, isDetecting, startDetection, stopDetection]);

  // Cleanup on unmount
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
```

- [ ] **Step 2: Verify hook compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/hooks/use-face-detection.ts
git commit -m "feat: add useFaceDetection hook with MediaPipe, label assignment, and 4-face limit"
```

---

### Task 5: Create the Face Overlay Component

**Files:**
- Create: `src/components/camera/face-overlay.tsx`

- [ ] **Step 1: Create the face overlay canvas component**

Create `src/components/camera/face-overlay.tsx`:

```tsx
"use client";

import { useCallback, useEffect, useRef } from "react";
import type { DetectedFace, NftItem, FaceAssignment } from "@/types";
import { useAppStore } from "@/stores/app-store";

interface FaceOverlayProps {
  /** Detected faces to draw bounding boxes for */
  faces: DetectedFace[];
  /** Width of the video/container in CSS pixels */
  containerWidth: number;
  /** Height of the video/container in CSS pixels */
  containerHeight: number;
  /** Whether the video is mirrored (front camera) */
  isMirrored: boolean;
  /** Optional class name for the canvas */
  className?: string;
}

/** Color palette for face bounding boxes (up to 4 faces) */
const FACE_COLORS = [
  "rgba(99, 102, 241, 0.9)",   // indigo
  "rgba(236, 72, 153, 0.9)",   // pink
  "rgba(34, 197, 94, 0.9)",    // green
  "rgba(251, 146, 60, 0.9)",   // orange
];

const FACE_FILL_COLORS = [
  "rgba(99, 102, 241, 0.1)",
  "rgba(236, 72, 153, 0.1)",
  "rgba(34, 197, 94, 0.1)",
  "rgba(251, 146, 60, 0.1)",
];

/** Cache for loaded NFT thumbnail images */
const nftImageCache = new Map<string, HTMLImageElement>();

function loadImage(url: string): Promise<HTMLImageElement> {
  if (nftImageCache.has(url)) {
    return Promise.resolve(nftImageCache.get(url)!);
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      nftImageCache.set(url, img);
      resolve(img);
    };
    img.onerror = reject;
    img.src = url;
  });
}

export function FaceOverlay({
  faces,
  containerWidth,
  containerHeight,
  isMirrored,
  className,
}: FaceOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nftImagesRef = useRef<Map<string, HTMLImageElement>>(new Map());

  const faceAssignments = useAppStore((s) => s.faceAssignments);
  const nfts = useAppStore((s) => s.nfts);

  // Preload NFT images when assignments change
  useEffect(() => {
    const loadAssignedImages = async () => {
      for (const assignment of faceAssignments) {
        if (assignment.nft?.imageUrl) {
          try {
            const img = await loadImage(assignment.nft.imageUrl);
            nftImagesRef.current.set(assignment.nft.imageUrl, img);
          } catch {
            // Failed to load NFT image, will skip rendering it
          }
        }
      }
    };
    loadAssignedImages();
  }, [faceAssignments]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Set canvas resolution to match container
    canvas.width = containerWidth * window.devicePixelRatio;
    canvas.height = containerHeight * window.devicePixelRatio;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);

    // Clear previous frame
    ctx.clearRect(0, 0, containerWidth, containerHeight);

    for (let i = 0; i < faces.length; i++) {
      const face = faces[i];
      const color = FACE_COLORS[i % FACE_COLORS.length];
      const fillColor = FACE_FILL_COLORS[i % FACE_FILL_COLORS.length];

      // Convert normalized coordinates to pixel coordinates
      let x = face.boundingBox.x * containerWidth;
      const y = face.boundingBox.y * containerHeight;
      const w = face.boundingBox.width * containerWidth;
      const h = face.boundingBox.height * containerHeight;

      // Mirror the x coordinate if using front camera
      if (isMirrored) {
        x = containerWidth - x - w;
      }

      // Draw bounding box fill
      ctx.fillStyle = fillColor;
      ctx.fillRect(x, y, w, h);

      // Draw bounding box border
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.setLineDash([]);
      ctx.strokeRect(x, y, w, h);

      // Draw corner brackets for a polished look
      const bracketSize = Math.min(w, h) * 0.15;
      const bracketWidth = 3;
      ctx.strokeStyle = color;
      ctx.lineWidth = bracketWidth;

      // Top-left corner
      ctx.beginPath();
      ctx.moveTo(x, y + bracketSize);
      ctx.lineTo(x, y);
      ctx.lineTo(x + bracketSize, y);
      ctx.stroke();

      // Top-right corner
      ctx.beginPath();
      ctx.moveTo(x + w - bracketSize, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + bracketSize);
      ctx.stroke();

      // Bottom-left corner
      ctx.beginPath();
      ctx.moveTo(x, y + h - bracketSize);
      ctx.lineTo(x, y + h);
      ctx.lineTo(x + bracketSize, y + h);
      ctx.stroke();

      // Bottom-right corner
      ctx.beginPath();
      ctx.moveTo(x + w - bracketSize, y + h);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x + w, y + h - bracketSize);
      ctx.stroke();

      // Draw face label
      ctx.font = "bold 11px sans-serif";
      ctx.textBaseline = "bottom";
      const labelText = face.label || `Face ${i + 1}`;
      const textMetrics = ctx.measureText(labelText);
      const labelPadX = 6;
      const labelPadY = 3;
      const labelW = textMetrics.width + labelPadX * 2;
      const labelH = 16 + labelPadY * 2;
      const labelX = x;
      const labelY = y - labelH;

      // Label background
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(labelX, labelY, labelW, labelH, 4);
      ctx.fill();

      // Label text
      ctx.fillStyle = "#ffffff";
      ctx.fillText(labelText, labelX + labelPadX, y - labelPadY);

      // Draw NFT thumbnail if assigned
      const assignment = faceAssignments.find((a) => a.faceIndex === face.index);
      if (assignment?.nft?.imageUrl) {
        const nftImg = nftImagesRef.current.get(assignment.nft.imageUrl);
        if (nftImg) {
          // Draw NFT thumbnail centered over the face, scaled to fit
          const thumbnailSize = Math.min(w, h) * 0.85;
          const thumbX = x + (w - thumbnailSize) / 2;
          const thumbY = y + (h - thumbnailSize) / 2;

          ctx.globalAlpha = 0.85;
          ctx.drawImage(nftImg, thumbX, thumbY, thumbnailSize, thumbnailSize);
          ctx.globalAlpha = 1.0;
        }
      }
    }
  }, [faces, containerWidth, containerHeight, isMirrored, faceAssignments]);

  // Redraw whenever inputs change
  useEffect(() => {
    draw();
  }, [draw]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: containerWidth,
        height: containerHeight,
        pointerEvents: "none",
      }}
    />
  );
}
```

- [ ] **Step 2: Verify component compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/camera/face-overlay.tsx
git commit -m "feat: add FaceOverlay component with bounding boxes, labels, and NFT thumbnails"
```

---

### Task 6: Create Camera Controls Component

**Files:**
- Create: `src/components/camera/camera-controls.tsx`

- [ ] **Step 1: Create the camera controls component**

Create `src/components/camera/camera-controls.tsx`:

```tsx
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAppStore } from "@/stores/app-store";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { TimerDuration, PhotoResolution } from "@/types";

interface CameraControlsProps {
  /** Called when user triggers the shutter (after countdown completes) */
  onCapture: () => void;
  /** Called when user switches camera */
  onSwitchCamera: () => void;
  /** Whether the device has multiple cameras */
  hasMultipleCameras: boolean;
  /** Whether the camera is streaming */
  isStreaming: boolean;
  /** Number of detected faces */
  faceCount: number;
}

const TIMER_OPTIONS: TimerDuration[] = [0, 3, 5, 10];
const RESOLUTION_OPTIONS: { value: PhotoResolution; label: string }[] = [
  { value: "standard", label: "1080p" },
  { value: "high", label: "4K" },
];

export function CameraControls({
  onCapture,
  onSwitchCamera,
  hasMultipleCameras,
  isStreaming,
  faceCount,
}: CameraControlsProps) {
  const cameraSettings = useAppStore((s) => s.cameraSettings);
  const toggleFlash = useAppStore((s) => s.toggleFlash);
  const toggleGrid = useAppStore((s) => s.toggleGrid);
  const setTimerDuration = useAppStore((s) => s.setTimerDuration);
  const setResolution = useAppStore((s) => s.setResolution);
  const countdownActive = useAppStore((s) => s.countdownActive);
  const countdownRemaining = useAppStore((s) => s.countdownRemaining);
  const setCountdownActive = useAppStore((s) => s.setCountdownActive);
  const setCountdownRemaining = useAppStore((s) => s.setCountdownRemaining);

  const [showTimerPicker, setShowTimerPicker] = useState(false);
  const [showResolutionPicker, setShowResolutionPicker] = useState(false);
  const countdownIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Cleanup countdown on unmount
  useEffect(() => {
    return () => {
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
      }
    };
  }, []);

  const handleShutter = useCallback(() => {
    if (!isStreaming || countdownActive) return;

    if (cameraSettings.timerDuration === 0) {
      onCapture();
      return;
    }

    // Start countdown
    setCountdownActive(true);
    setCountdownRemaining(cameraSettings.timerDuration);

    let remaining = cameraSettings.timerDuration;

    countdownIntervalRef.current = setInterval(() => {
      remaining -= 1;
      setCountdownRemaining(remaining);

      if (remaining <= 0) {
        if (countdownIntervalRef.current) {
          clearInterval(countdownIntervalRef.current);
          countdownIntervalRef.current = null;
        }
        setCountdownActive(false);
        setCountdownRemaining(0);
        onCapture();
      }
    }, 1000);
  }, [
    isStreaming,
    countdownActive,
    cameraSettings.timerDuration,
    onCapture,
    setCountdownActive,
    setCountdownRemaining,
  ]);

  const handleCancelCountdown = useCallback(() => {
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    setCountdownActive(false);
    setCountdownRemaining(0);
  }, [setCountdownActive, setCountdownRemaining]);

  return (
    <div className="flex flex-col gap-3">
      {/* Top toolbar: flash, timer, grid, resolution */}
      <div className="flex items-center justify-between px-2">
        {/* Flash toggle */}
        <button
          type="button"
          onClick={toggleFlash}
          className={cn(
            "flex h-10 w-10 items-center justify-center rounded-full transition-colors",
            cameraSettings.flashEnabled
              ? "bg-yellow-500/20 text-yellow-400"
              : "bg-white/10 text-white/60"
          )}
          aria-label={cameraSettings.flashEnabled ? "Disable flash" : "Enable flash"}
        >
          <FlashIcon enabled={cameraSettings.flashEnabled} />
        </button>

        {/* Timer selector */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowTimerPicker(!showTimerPicker);
              setShowResolutionPicker(false);
            }}
            className={cn(
              "flex h-10 items-center gap-1 rounded-full px-3 transition-colors",
              cameraSettings.timerDuration > 0
                ? "bg-primary/20 text-primary"
                : "bg-white/10 text-white/60"
            )}
            aria-label="Set timer"
          >
            <TimerIcon />
            {cameraSettings.timerDuration > 0 && (
              <span className="text-xs font-medium">{cameraSettings.timerDuration}s</span>
            )}
          </button>
          {showTimerPicker && (
            <div className="absolute top-12 left-1/2 z-10 flex -translate-x-1/2 gap-1 rounded-xl bg-black/90 p-2 shadow-lg backdrop-blur">
              {TIMER_OPTIONS.map((duration) => (
                <button
                  key={duration}
                  type="button"
                  onClick={() => {
                    setTimerDuration(duration);
                    setShowTimerPicker(false);
                  }}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                    cameraSettings.timerDuration === duration
                      ? "bg-primary text-primary-foreground"
                      : "text-white/70 hover:bg-white/10"
                  )}
                >
                  {duration === 0 ? "Off" : `${duration}s`}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Grid toggle */}
        <button
          type="button"
          onClick={toggleGrid}
          className={cn(
            "flex h-10 w-10 items-center justify-center rounded-full transition-colors",
            cameraSettings.gridEnabled
              ? "bg-primary/20 text-primary"
              : "bg-white/10 text-white/60"
          )}
          aria-label={cameraSettings.gridEnabled ? "Hide grid" : "Show grid"}
        >
          <GridIcon />
        </button>

        {/* Resolution selector */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowResolutionPicker(!showResolutionPicker);
              setShowTimerPicker(false);
            }}
            className={cn(
              "flex h-10 items-center gap-1 rounded-full px-3 transition-colors",
              cameraSettings.resolution === "high"
                ? "bg-primary/20 text-primary"
                : "bg-white/10 text-white/60"
            )}
            aria-label="Set resolution"
          >
            <ResolutionIcon />
            <span className="text-xs font-medium">
              {cameraSettings.resolution === "high" ? "4K" : "HD"}
            </span>
          </button>
          {showResolutionPicker && (
            <div className="absolute top-12 right-0 z-10 flex gap-1 rounded-xl bg-black/90 p-2 shadow-lg backdrop-blur">
              {RESOLUTION_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setResolution(opt.value);
                    setShowResolutionPicker(false);
                  }}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                    cameraSettings.resolution === opt.value
                      ? "bg-primary text-primary-foreground"
                      : "text-white/70 hover:bg-white/10"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Face count indicator */}
      {faceCount > 0 && (
        <div className="flex justify-center">
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/80">
            {faceCount} {faceCount === 1 ? "face" : "faces"} detected
          </span>
        </div>
      )}

      {/* Bottom controls: switch camera, shutter, placeholder */}
      <div className="flex items-center justify-around px-4 py-2">
        {/* Switch camera button */}
        {hasMultipleCameras ? (
          <button
            type="button"
            onClick={onSwitchCamera}
            disabled={!isStreaming || countdownActive}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 disabled:opacity-40"
            aria-label="Switch camera"
          >
            <SwitchCameraIcon />
          </button>
        ) : (
          <div className="h-12 w-12" />
        )}

        {/* Shutter button */}
        {countdownActive ? (
          <button
            type="button"
            onClick={handleCancelCountdown}
            className="relative flex h-20 w-20 items-center justify-center rounded-full border-4 border-red-400 bg-red-500/20 transition-colors hover:bg-red-500/30"
            aria-label="Cancel countdown"
          >
            <span className="text-2xl font-bold text-red-400">
              {countdownRemaining}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleShutter}
            disabled={!isStreaming}
            className="relative flex h-20 w-20 items-center justify-center rounded-full border-4 border-white bg-white/20 transition-all hover:bg-white/30 active:scale-90 disabled:opacity-40"
            aria-label="Take photo"
          >
            <div className="h-16 w-16 rounded-full bg-white" />
          </button>
        )}

        {/* Placeholder for symmetry / future use */}
        <div className="h-12 w-12" />
      </div>
    </div>
  );
}

// --- Inline SVG Icons ---

function FlashIcon({ enabled }: { enabled: boolean }) {
  if (enabled) {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
        <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
      </svg>
    );
  }
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
      <line x1="2" y1="2" x2="22" y2="22" />
    </svg>
  );
}

function TimerIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function GridIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <line x1="3" y1="9" x2="21" y2="9" />
      <line x1="3" y1="15" x2="21" y2="15" />
      <line x1="9" y1="3" x2="9" y2="21" />
      <line x1="15" y1="3" x2="15" y2="21" />
    </svg>
  );
}

function ResolutionIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      <rect width="18" height="14" x="3" y="5" rx="2" />
      <path d="M7 15V9l4 3-4 3z" />
      <line x1="15" y1="9" x2="17" y2="9" />
      <line x1="15" y1="12" x2="17" y2="12" />
      <line x1="15" y1="15" x2="17" y2="15" />
    </svg>
  );
}

function SwitchCameraIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      <path d="M11 19H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5" />
      <path d="M13 5h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-5" />
      <circle cx="12" cy="12" r="3" />
      <path d="m18 22-3-3 3-3" />
      <path d="m6 2 3 3-3 3" />
    </svg>
  );
}
```

- [ ] **Step 2: Verify component compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/camera/camera-controls.tsx
git commit -m "feat: add CameraControls with shutter, flash, timer, grid, resolution, and switch"
```

---

### Task 7: Create the Capture Review Component

**Files:**
- Create: `src/components/camera/capture-review.tsx`

- [ ] **Step 1: Create the capture review component with draggable face boxes**

Create `src/components/camera/capture-review.tsx`:

```tsx
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAppStore } from "@/stores/app-store";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { AdjustableFaceBox, FaceBoundingBox } from "@/types";

interface CaptureReviewProps {
  /** Called when user accepts the capture and proceeds to NFT assignment */
  onAccept: () => void;
  /** Called when user wants to retake the photo */
  onRetake: () => void;
}

type DragMode = "move" | "resize-tl" | "resize-tr" | "resize-bl" | "resize-br" | null;

const FACE_COLORS = [
  "rgba(99, 102, 241, 0.9)",
  "rgba(236, 72, 153, 0.9)",
  "rgba(34, 197, 94, 0.9)",
  "rgba(251, 146, 60, 0.9)",
];

/** Minimum face box size in normalized coordinates */
const MIN_BOX_SIZE = 0.03;

/** Size of resize handle hotspots in CSS pixels */
const HANDLE_SIZE = 24;

export function CaptureReview({ onAccept, onRetake }: CaptureReviewProps) {
  const capturedPhotoData = useAppStore((s) => s.capturedPhotoData);
  const adjustableFaceBoxes = useAppStore((s) => s.adjustableFaceBoxes);
  const setAdjustableFaceBoxes = useAppStore((s) => s.setAdjustableFaceBoxes);
  const updateAdjustableFaceBox = useAppStore((s) => s.updateAdjustableFaceBox);
  const selectFaceBox = useAppStore((s) => s.selectFaceBox);

  const containerRef = useRef<HTMLDivElement>(null);
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const [dragState, setDragState] = useState<{
    faceIndex: number;
    mode: DragMode;
    startX: number;
    startY: number;
    startBox: FaceBoundingBox;
  } | null>(null);

  // Measure container size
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

  // Convert pixel coordinates to normalized coordinates
  const pixelToNormalized = useCallback(
    (px: number, py: number) => ({
      x: px / containerSize.width,
      y: py / containerSize.height,
    }),
    [containerSize]
  );

  // Handle pointer down on a face box
  const handlePointerDown = useCallback(
    (e: React.PointerEvent, faceIndex: number, mode: DragMode) => {
      e.preventDefault();
      e.stopPropagation();

      const box = adjustableFaceBoxes.find((b) => b.faceIndex === faceIndex);
      if (!box) return;

      selectFaceBox(faceIndex);
      setDragState({
        faceIndex,
        mode,
        startX: e.clientX,
        startY: e.clientY,
        startBox: { ...box.boundingBox },
      });

      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    },
    [adjustableFaceBoxes, selectFaceBox]
  );

  // Handle pointer move during drag
  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!dragState) return;

      const dx = (e.clientX - dragState.startX) / containerSize.width;
      const dy = (e.clientY - dragState.startY) / containerSize.height;
      const { startBox, mode, faceIndex } = dragState;

      let newBox: FaceBoundingBox;

      switch (mode) {
        case "move": {
          const newX = Math.max(0, Math.min(1 - startBox.width, startBox.x + dx));
          const newY = Math.max(0, Math.min(1 - startBox.height, startBox.y + dy));
          newBox = { ...startBox, x: newX, y: newY };
          break;
        }
        case "resize-tl": {
          const newX = Math.min(startBox.x + startBox.width - MIN_BOX_SIZE, Math.max(0, startBox.x + dx));
          const newY = Math.min(startBox.y + startBox.height - MIN_BOX_SIZE, Math.max(0, startBox.y + dy));
          newBox = {
            x: newX,
            y: newY,
            width: startBox.x + startBox.width - newX,
            height: startBox.y + startBox.height - newY,
          };
          break;
        }
        case "resize-tr": {
          const newWidth = Math.max(MIN_BOX_SIZE, Math.min(1 - startBox.x, startBox.width + dx));
          const newY = Math.min(startBox.y + startBox.height - MIN_BOX_SIZE, Math.max(0, startBox.y + dy));
          newBox = {
            x: startBox.x,
            y: newY,
            width: newWidth,
            height: startBox.y + startBox.height - newY,
          };
          break;
        }
        case "resize-bl": {
          const newX = Math.min(startBox.x + startBox.width - MIN_BOX_SIZE, Math.max(0, startBox.x + dx));
          const newHeight = Math.max(MIN_BOX_SIZE, Math.min(1 - startBox.y, startBox.height + dy));
          newBox = {
            x: newX,
            y: startBox.y,
            width: startBox.x + startBox.width - newX,
            height: newHeight,
          };
          break;
        }
        case "resize-br": {
          const newWidth = Math.max(MIN_BOX_SIZE, Math.min(1 - startBox.x, startBox.width + dx));
          const newHeight = Math.max(MIN_BOX_SIZE, Math.min(1 - startBox.y, startBox.height + dy));
          newBox = {
            x: startBox.x,
            y: startBox.y,
            width: newWidth,
            height: newHeight,
          };
          break;
        }
        default:
          return;
      }

      updateAdjustableFaceBox(faceIndex, { boundingBox: newBox });
    },
    [dragState, containerSize, updateAdjustableFaceBox]
  );

  const handlePointerUp = useCallback(() => {
    setDragState(null);
  }, []);

  // Deselect when clicking on background
  const handleBackgroundClick = useCallback(() => {
    setAdjustableFaceBoxes(
      adjustableFaceBoxes.map((box) => ({ ...box, isSelected: false }))
    );
  }, [adjustableFaceBoxes, setAdjustableFaceBoxes]);

  if (!capturedPhotoData) return null;

  return (
    <div className="flex flex-col gap-4">
      {/* Photo with adjustable face boxes */}
      <div
        ref={containerRef}
        className="relative mx-auto w-full max-w-lg overflow-hidden rounded-2xl bg-black"
        style={{
          aspectRatio: `${capturedPhotoData.width} / ${capturedPhotoData.height}`,
        }}
        onClick={handleBackgroundClick}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        {/* Captured photo */}
        <img
          src={capturedPhotoData.dataUrl}
          alt="Captured photo"
          className="block h-full w-full object-contain"
          draggable={false}
        />

        {/* Adjustable face boxes */}
        {adjustableFaceBoxes.map((box, i) => {
          const color = FACE_COLORS[i % FACE_COLORS.length];
          const left = box.boundingBox.x * containerSize.width;
          const top = box.boundingBox.y * containerSize.height;
          const width = box.boundingBox.width * containerSize.width;
          const height = box.boundingBox.height * containerSize.height;

          return (
            <div
              key={box.faceIndex}
              className="absolute"
              style={{
                left,
                top,
                width,
                height,
              }}
            >
              {/* Bounding box border */}
              <div
                className={cn(
                  "absolute inset-0 border-2 transition-colors",
                  box.isSelected ? "border-solid" : "border-dashed"
                )}
                style={{ borderColor: color }}
                onPointerDown={(e) => handlePointerDown(e, box.faceIndex, "move")}
              />

              {/* Face label */}
              <div
                className="absolute -top-6 left-0 rounded px-2 py-0.5 text-xs font-medium text-white"
                style={{ backgroundColor: color }}
              >
                {box.label}
              </div>

              {/* Resize handles (only shown when selected) */}
              {box.isSelected && (
                <>
                  {/* Top-left handle */}
                  <div
                    className="absolute -left-2 -top-2 h-4 w-4 rounded-full border-2 bg-white"
                    style={{ borderColor: color, touchAction: "none" }}
                    onPointerDown={(e) => handlePointerDown(e, box.faceIndex, "resize-tl")}
                  />
                  {/* Top-right handle */}
                  <div
                    className="absolute -right-2 -top-2 h-4 w-4 rounded-full border-2 bg-white"
                    style={{ borderColor: color, touchAction: "none" }}
                    onPointerDown={(e) => handlePointerDown(e, box.faceIndex, "resize-tr")}
                  />
                  {/* Bottom-left handle */}
                  <div
                    className="absolute -bottom-2 -left-2 h-4 w-4 rounded-full border-2 bg-white"
                    style={{ borderColor: color, touchAction: "none" }}
                    onPointerDown={(e) => handlePointerDown(e, box.faceIndex, "resize-bl")}
                  />
                  {/* Bottom-right handle */}
                  <div
                    className="absolute -bottom-2 -right-2 h-4 w-4 rounded-full border-2 bg-white"
                    style={{ borderColor: color, touchAction: "none" }}
                    onPointerDown={(e) => handlePointerDown(e, box.faceIndex, "resize-br")}
                  />
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Instructions */}
      <p className="text-center text-sm text-muted-foreground">
        {adjustableFaceBoxes.length > 0
          ? "Tap a face box to select it. Drag to move, use corners to resize."
          : "No faces detected. You can proceed or retake the photo."}
      </p>

      {/* Action buttons */}
      <div className="flex gap-3 px-4">
        <Button
          variant="outline"
          className="flex-1"
          onClick={onRetake}
        >
          Retake
        </Button>
        <Button
          className="flex-1"
          onClick={onAccept}
        >
          {adjustableFaceBoxes.length > 0
            ? `Continue with ${adjustableFaceBoxes.length} ${adjustableFaceBoxes.length === 1 ? "face" : "faces"}`
            : "Continue"}
        </Button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify component compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/camera/capture-review.tsx
git commit -m "feat: add CaptureReview component with draggable and resizable face boxes"
```

---

### Task 8: Create the Camera View Component

**Files:**
- Create: `src/components/camera/camera-view.tsx`

- [ ] **Step 1: Create the main camera view component**

Create `src/components/camera/camera-view.tsx`:

```tsx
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
```

- [ ] **Step 2: Verify component compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/camera/camera-view.tsx
git commit -m "feat: add CameraView component orchestrating video, face detection, overlay, and controls"
```

---

### Task 9: Update Camera Page

**Files:**
- Modify: `src/app/camera/page.tsx`

- [ ] **Step 1: Replace the camera page stub with the CameraView component**

Replace `src/app/camera/page.tsx` with:

```tsx
"use client";

import { CameraView } from "@/components/camera/camera-view";

export default function CameraPage() {
  return (
    <div className="flex min-h-[calc(100vh-7.5rem)] flex-col justify-center">
      <CameraView />
    </div>
  );
}
```

- [ ] **Step 2: Verify the page compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Verify the page renders in browser**

Run:
```bash
npm run dev
```

Navigate to `http://localhost:3000/camera`.

Expected: Camera permission prompt appears. After granting access, live video feed displays in a 3:4 aspect ratio container. Face bounding boxes appear over detected faces. Bottom controls show shutter button, camera switch (if device has multiple cameras), and top toolbar has flash/timer/grid/resolution toggles.

- [ ] **Step 4: Commit**

```bash
git add src/app/camera/page.tsx
git commit -m "feat: wire CameraView into camera page, replacing stub"
```

---

### Task 10: Copy MediaPipe WASM Files for Offline/Local Use

**Files:**
- Modify: `next.config.ts`

- [ ] **Step 1: Add copy-webpack-plugin for MediaPipe WASM assets**

Run:
```bash
npm i -D copy-webpack-plugin
```

Expected: Package installed.

- [ ] **Step 2: Update Next.js config to copy MediaPipe WASM files to public**

Update `next.config.ts` to add a webpack config that copies the WASM files from `node_modules/@mediapipe/tasks-vision/wasm` to `public/mediapipe`:

```ts
import withSerwistInit from "@serwist/next";
import type { NextConfig } from "next";
import CopyPlugin from "copy-webpack-plugin";
import path from "path";

const withSerwist = withSerwistInit({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV === "development",
});

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https" as const, hostname: "**" },
    ],
  },
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.plugins = config.plugins || [];
      config.plugins.push(
        new CopyPlugin({
          patterns: [
            {
              from: path.join(
                __dirname,
                "node_modules/@mediapipe/tasks-vision/wasm"
              ),
              to: path.join(__dirname, "public/mediapipe/wasm"),
              noErrorOnMissing: true,
            },
          ],
        })
      );
    }
    return config;
  },
};

export default withSerwist(nextConfig);
```

- [ ] **Step 3: Update useFaceDetection to prefer local WASM path**

In `src/hooks/use-face-detection.ts`, update the `FilesetResolver.forVisionTasks` call to prefer the local path with a CDN fallback:

Replace this line:
```ts
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
        );
```

With:
```ts
        // Prefer local WASM files (copied by webpack), fall back to CDN
        let vision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>;
        try {
          vision = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
        } catch {
          vision = await FilesetResolver.forVisionTasks(
            "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
          );
        }
```

- [ ] **Step 4: Add `public/mediapipe/` to `.gitignore`**

Append to `.gitignore`:
```
# MediaPipe WASM files (copied at build time)
public/mediapipe/
```

- [ ] **Step 5: Verify build succeeds**

Run:
```bash
npm run build
```

Expected: Build succeeds. `public/mediapipe/wasm/` directory populated with WASM files.

- [ ] **Step 6: Commit**

```bash
git add next.config.ts src/hooks/use-face-detection.ts .gitignore
git commit -m "feat: copy MediaPipe WASM files locally with CDN fallback"
```

---

### Task 11: Integration Testing and Performance Verification

**Files:** None (verification only)

- [ ] **Step 1: Verify type check passes**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors across all new and modified files.

- [ ] **Step 2: Verify lint passes**

Run:
```bash
npm run lint
```

Expected: No lint errors (warnings are acceptable).

- [ ] **Step 3: Verify production build succeeds**

Run:
```bash
npm run build
```

Expected: Build succeeds with no errors. All camera pages and components are bundled.

- [ ] **Step 4: Manual integration test — camera access**

Run:
```bash
npm run dev
```

Navigate to `http://localhost:3000/camera` on a device with a camera (or use Chrome DevTools device emulation).

Test the following:
1. Camera permission prompt appears and granting access shows live video feed.
2. Face bounding boxes appear over detected faces with labels ("Center", "Left", "Right", etc.).
3. Shutter button captures the photo and transitions to review mode.
4. In review mode, face boxes appear over detected faces with drag handles.
5. Tapping a face box selects it and shows resize handles at corners.
6. Dragging a face box moves it. Dragging a corner handle resizes it.
7. "Retake" returns to live camera mode.
8. "Continue" button is present and clickable.

Expected: All checks pass.

- [ ] **Step 5: Manual integration test — camera controls**

Test the following:
1. Flash toggle button toggles between on/off states (visual change, actual torch only on devices that support it).
2. Timer picker opens when timer button is tapped, shows Off/3s/5s/10s options.
3. Selecting a timer duration shows it on the button.
4. Pressing shutter with timer active shows countdown overlay with decreasing number.
5. Tapping countdown cancels it.
6. Grid toggle shows/hides rule-of-thirds grid lines.
7. Resolution picker shows HD/4K options.
8. Camera switch button (if device has multiple cameras) switches between front and rear.

Expected: All checks pass.

- [ ] **Step 6: Manual performance test**

Open Chrome DevTools Performance tab. Record a 5-second capture of the camera page with face detection running.

Expected: Frame rate stays at or above 15 FPS during live detection. No long tasks (>50ms) that block the main thread repeatedly. Memory usage remains stable (no leaks from face detection loop).

- [ ] **Step 7: Fix any issues found**

Address any build errors, type errors, lint issues, or functional bugs discovered during testing. Re-run all checks after fixing.

- [ ] **Step 8: Final commit**

```bash
git add -A
git commit -m "fix: resolve any integration issues from camera and face detection setup"
```

Only commit if there were actual fixes needed. Skip if everything passed clean.

---

### Task 12: Verify Full Build and Summarize

**Files:** None (verification only)

- [ ] **Step 1: Run final clean build**

Run:
```bash
rm -rf .next
npm run build
```

Expected: Full clean build succeeds.

- [ ] **Step 2: Verify all new files exist**

Run:
```bash
ls -la src/hooks/use-camera.ts src/hooks/use-face-detection.ts src/components/camera/camera-view.tsx src/components/camera/camera-controls.tsx src/components/camera/face-overlay.tsx src/components/camera/capture-review.tsx
```

Expected: All six files exist.

- [ ] **Step 3: Verify camera page is not a stub**

Run:
```bash
grep -c "CameraView" src/app/camera/page.tsx
```

Expected: Output is `1` or greater (confirms the page imports CameraView, not the old stub text).

- [ ] **Step 4: Run type check one final time**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 5: Summary of what was built**

Confirm the following capabilities are implemented:

| Feature | Status |
|---------|--------|
| Camera access via getUserMedia | Implemented in `useCamera` hook |
| Front/rear camera toggle | Implemented via `switchCamera` + `setCameraFacing` |
| Flash toggle (torch API) | Implemented with graceful fallback |
| Countdown timer (0/3/5/10s) | Implemented in `CameraControls` |
| Grid overlay (rule of thirds) | Implemented in `CameraView` |
| Photo capture to base64 | Implemented in `useCamera.capturePhoto` |
| MediaPipe Face Detection | Implemented in `useFaceDetection` hook |
| Face bounding boxes on canvas | Implemented in `FaceOverlay` |
| NFT thumbnail preview over faces | Implemented in `FaceOverlay` |
| >4 faces: show 4 largest | Implemented in `selectLargestFaces` |
| Post-capture face box adjustment | Implemented in `CaptureReview` |
| Resolution selection (HD/4K) | Implemented in `CameraControls` |
| 15-20 FPS target | Throttled via `detectionIntervalMs: 66` (~15 FPS) |
