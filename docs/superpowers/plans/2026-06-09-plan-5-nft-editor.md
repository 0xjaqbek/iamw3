# Plan 5: NFT Editor

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a dedicated NFT editor screen that lets users prepare NFTs for use as face filters -- with free tools (background removal, resize, rotate, flip, opacity, border) and premium tools (color filters, crop-to-shape, accessories overlay, brightness/contrast/saturation, erase brush) -- saving prepared versions to IndexedDB while keeping originals untouched.

**Architecture:** The editor uses HTML5 Canvas API for all client-side image manipulation, maintaining a non-destructive editing pipeline where each operation is applied to the canvas in sequence from the original image. Editor state is managed by a custom `useNftEditor` hook backed by Zustand. Prepared NFT images are stored as base64 PNGs in IndexedDB via a dedicated storage module, and the collection picker shows a badge on NFTs that have prepared versions.

**Tech Stack:** Next.js 16, TypeScript, HTML5 Canvas API, Zustand v5, IndexedDB (idb-keyval), shadcn/ui, Tailwind CSS v4, touch-action/pointer events for mobile gestures

---

## File Structure

```
src/
├── app/
│   └── editor/
│       └── page.tsx                         # Updated: mounts NftEditor with route params
├── components/
│   └── editor/
│       ├── nft-editor.tsx                   # Main editor component (orchestrator)
│       ├── editor-canvas.tsx                # Canvas-based editing surface
│       ├── editor-toolbar.tsx               # Tool selection bar (scrollable)
│       └── tools/
│           ├── background-removal.tsx       # Free: auto-remove + touch-up brush
│           ├── resize-tool.tsx              # Free: pinch-to-zoom, slider, aspect ratio
│           ├── rotate-tool.tsx              # Free: free rotation + 90deg snap
│           ├── flip-tool.tsx                # Free: horizontal/vertical flip
│           ├── opacity-tool.tsx             # Free: 0-100% slider
│           ├── border-tool.tsx              # Free: color, thickness outline
│           ├── filters-tool.tsx             # Premium: grayscale, sepia, neon, invert
│           ├── crop-shape-tool.tsx          # Premium: circle, oval, diamond, hex, custom
│           ├── accessories-tool.tsx         # Premium: hats, glasses, speech bubbles
│           ├── brightness-tool.tsx          # Premium: brightness/contrast/saturation
│           └── erase-tool.tsx               # Premium: manual erase brush
├── hooks/
│   └── use-nft-editor.ts                   # Editor state management (Zustand slice)
└── lib/
    └── editor/
        ├── canvas-operations.ts            # Canvas manipulation utilities
        └── indexeddb.ts                     # Prepared NFT storage in IndexedDB
```

**Dependencies from other plans:**
- `POST /api/background-removal` -- FastAPI endpoint from Plan 4 (accepts base64 image, returns base64 with background removed)
- `NftItem` type from `src/types/index.ts` (Plan 1) -- has `id`, `name`, `collection`, `imageUrl`, `chain`, `contractAddress`, `tokenId`, `preparedImageUrl?`
- `useAppStore` from `src/stores/app-store.ts` (Plan 1) -- `nfts` array, `setNfts`
- shadcn/ui components: `Button`, `Slider`, `Dialog`, `Badge`, `Tabs`, `Sheet`, `Sonner` (Plan 1)
- Editor page stub at `src/app/editor/page.tsx` (Plan 1)

---

### Task 1: Install Dependencies and Set Up IndexedDB Storage

**Files:**
- Create: `src/lib/editor/indexeddb.ts`
- Modify: `package.json` (add `idb-keyval`)

- [ ] **Step 1: Install idb-keyval for IndexedDB access**

Run:
```bash
npm i idb-keyval
```

Expected: Package installed. `idb-keyval` provides a simple promise-based API over IndexedDB.

- [ ] **Step 2: Create the IndexedDB storage module**

Create `src/lib/editor/indexeddb.ts`:
```ts
import { createStore, get, set, del, keys, getMany } from "idb-keyval";

// Dedicated IndexedDB store for prepared NFT images
const preparedNftStore = createStore("nft-editor-db", "prepared-nfts");

export interface PreparedNft {
  nftId: string;
  originalImageUrl: string;
  preparedImageBase64: string; // data:image/png;base64,...
  editOperations: EditOperation[];
  createdAt: number;
  updatedAt: number;
}

export interface EditOperation {
  type:
    | "background-removal"
    | "resize"
    | "rotate"
    | "flip"
    | "opacity"
    | "border"
    | "filter"
    | "crop-shape"
    | "accessory"
    | "brightness"
    | "erase";
  params: Record<string, unknown>;
  timestamp: number;
}

/**
 * Save a prepared NFT image to IndexedDB.
 * Key is the NFT id so each NFT has at most one prepared version.
 */
export async function savePreparedNft(
  nftId: string,
  data: Omit<PreparedNft, "nftId">
): Promise<void> {
  const entry: PreparedNft = { nftId, ...data };
  await set(nftId, entry, preparedNftStore);
}

/**
 * Get a single prepared NFT by its id.
 */
export async function getPreparedNft(
  nftId: string
): Promise<PreparedNft | undefined> {
  return get<PreparedNft>(nftId, preparedNftStore);
}

/**
 * Delete a prepared NFT version.
 */
export async function deletePreparedNft(nftId: string): Promise<void> {
  await del(nftId, preparedNftStore);
}

/**
 * Get all NFT ids that have prepared versions.
 */
export async function getPreparedNftIds(): Promise<string[]> {
  const allKeys = await keys(preparedNftStore);
  return allKeys as string[];
}

/**
 * Get all prepared NFTs at once (for bulk badge display).
 */
export async function getAllPreparedNfts(): Promise<PreparedNft[]> {
  const allKeys = await keys(preparedNftStore);
  const values = await getMany<PreparedNft>(allKeys as string[], preparedNftStore);
  return values.filter(Boolean);
}

/**
 * Check if a specific NFT has a prepared version.
 */
export async function hasPreparedVersion(nftId: string): Promise<boolean> {
  const entry = await get(nftId, preparedNftStore);
  return entry !== undefined;
}
```

- [ ] **Step 3: Verify the module compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 4: Commit**

```bash
git add src/lib/editor/indexeddb.ts package.json package-lock.json
git commit -m "feat(editor): add IndexedDB storage for prepared NFTs"
```

---

### Task 2: Canvas Operations Utility Library

**Files:**
- Create: `src/lib/editor/canvas-operations.ts`

- [ ] **Step 1: Create the canvas operations module**

Create `src/lib/editor/canvas-operations.ts`:
```ts
/**
 * Canvas manipulation utilities for the NFT editor.
 * All operations work on OffscreenCanvas or HTMLCanvasElement.
 * Each function takes source image data and returns a new canvas
 * to maintain non-destructive editing.
 */

// ─── Image Loading ───────────────────────────────────────────

/**
 * Load an image from a URL or base64 string into an HTMLImageElement.
 */
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(new Error(`Failed to load image: ${e}`));
    img.src = src;
  });
}

/**
 * Create a canvas from an image, optionally at a specific size.
 */
export function imageToCanvas(
  img: HTMLImageElement,
  width?: number,
  height?: number
): HTMLCanvasElement {
  const w = width ?? img.naturalWidth;
  const h = height ?? img.naturalHeight;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0, w, h);
  return canvas;
}

/**
 * Convert a canvas to a base64 PNG data URL.
 */
export function canvasToBase64(canvas: HTMLCanvasElement): string {
  return canvas.toDataURL("image/png");
}

/**
 * Convert a canvas to a Blob.
 */
export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Failed to convert canvas to blob"));
      },
      "image/png",
      1.0
    );
  });
}

// ─── Resize / Scale ──────────────────────────────────────────

export interface ResizeParams {
  width: number;
  height: number;
  maintainAspectRatio: boolean;
}

/**
 * Resize an image canvas to the given dimensions.
 * If maintainAspectRatio is true, fits within the bounding box.
 */
export function resizeCanvas(
  source: HTMLCanvasElement,
  params: ResizeParams
): HTMLCanvasElement {
  let targetW = params.width;
  let targetH = params.height;

  if (params.maintainAspectRatio) {
    const aspect = source.width / source.height;
    if (targetW / targetH > aspect) {
      targetW = Math.round(targetH * aspect);
    } else {
      targetH = Math.round(targetW / aspect);
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d")!;

  // Use high-quality image smoothing
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, targetW, targetH);
  return canvas;
}

/**
 * Scale a canvas by a multiplier (e.g. 0.5 = half size, 2.0 = double).
 */
export function scaleCanvas(
  source: HTMLCanvasElement,
  scale: number
): HTMLCanvasElement {
  return resizeCanvas(source, {
    width: Math.round(source.width * scale),
    height: Math.round(source.height * scale),
    maintainAspectRatio: false,
  });
}

// ─── Rotate ──────────────────────────────────────────────────

/**
 * Rotate a canvas by the given angle in degrees.
 * Expands canvas to fit the rotated image.
 */
export function rotateCanvas(
  source: HTMLCanvasElement,
  angleDegrees: number
): HTMLCanvasElement {
  const radians = (angleDegrees * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));

  const newW = Math.ceil(source.width * cos + source.height * sin);
  const newH = Math.ceil(source.width * sin + source.height * cos);

  const canvas = document.createElement("canvas");
  canvas.width = newW;
  canvas.height = newH;
  const ctx = canvas.getContext("2d")!;

  ctx.translate(newW / 2, newH / 2);
  ctx.rotate(radians);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return canvas;
}

/**
 * Snap-rotate by 90 degrees (1=90, 2=180, 3=270).
 */
export function rotateCanvas90(
  source: HTMLCanvasElement,
  times: 1 | 2 | 3
): HTMLCanvasElement {
  return rotateCanvas(source, times * 90);
}

// ─── Flip ────────────────────────────────────────────────────

export type FlipDirection = "horizontal" | "vertical";

/**
 * Flip a canvas horizontally or vertically.
 */
export function flipCanvas(
  source: HTMLCanvasElement,
  direction: FlipDirection
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext("2d")!;

  if (direction === "horizontal") {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  } else {
    ctx.translate(0, canvas.height);
    ctx.scale(1, -1);
  }

  ctx.drawImage(source, 0, 0);
  return canvas;
}

// ─── Opacity ─────────────────────────────────────────────────

/**
 * Apply global opacity to a canvas (0-100).
 * Renders the image with the given alpha onto a transparent canvas.
 */
export function applyOpacity(
  source: HTMLCanvasElement,
  opacityPercent: number
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext("2d")!;

  ctx.globalAlpha = Math.max(0, Math.min(1, opacityPercent / 100));
  ctx.drawImage(source, 0, 0);
  ctx.globalAlpha = 1;
  return canvas;
}

// ─── Border / Outline ────────────────────────────────────────

export interface BorderParams {
  color: string;
  thickness: number;
}

/**
 * Add a colored border/outline around the non-transparent pixels.
 * Uses edge detection on the alpha channel.
 */
export function applyBorder(
  source: HTMLCanvasElement,
  params: BorderParams
): HTMLCanvasElement {
  const { color, thickness } = params;
  if (thickness <= 0) return source;

  // Create output canvas with extra room for the border
  const padding = thickness;
  const canvas = document.createElement("canvas");
  canvas.width = source.width + padding * 2;
  canvas.height = source.height + padding * 2;
  const ctx = canvas.getContext("2d")!;

  // Draw the outline by stamping the silhouette in the border color
  // at offsets around the original position
  ctx.globalCompositeOperation = "source-over";

  // Create a silhouette canvas (solid color with original alpha)
  const silhouette = document.createElement("canvas");
  silhouette.width = source.width;
  silhouette.height = source.height;
  const silCtx = silhouette.getContext("2d")!;
  silCtx.drawImage(source, 0, 0);
  silCtx.globalCompositeOperation = "source-in";
  silCtx.fillStyle = color;
  silCtx.fillRect(0, 0, silhouette.width, silhouette.height);

  // Stamp the silhouette at offsets to create border effect
  const steps = Math.max(36, thickness * 4);
  for (let i = 0; i < steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    const dx = Math.cos(angle) * thickness;
    const dy = Math.sin(angle) * thickness;
    ctx.drawImage(silhouette, padding + dx, padding + dy);
  }

  // Draw original image on top
  ctx.drawImage(source, padding, padding);
  return canvas;
}

// ─── Color Filters (Premium) ────────────────────────────────

export type FilterType = "grayscale" | "sepia" | "neon" | "invert" | "warm" | "cool" | "vintage";

/**
 * Apply a color filter using CSS filter-equivalent pixel manipulation.
 */
export function applyFilter(
  source: HTMLCanvasElement,
  filterType: FilterType
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(source, 0, 0);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;

  switch (filterType) {
    case "grayscale":
      for (let i = 0; i < data.length; i += 4) {
        const avg = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
        data[i] = avg;
        data[i + 1] = avg;
        data[i + 2] = avg;
      }
      break;

    case "sepia":
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        data[i] = Math.min(255, r * 0.393 + g * 0.769 + b * 0.189);
        data[i + 1] = Math.min(255, r * 0.349 + g * 0.686 + b * 0.168);
        data[i + 2] = Math.min(255, r * 0.272 + g * 0.534 + b * 0.131);
      }
      break;

    case "neon":
      for (let i = 0; i < data.length; i += 4) {
        data[i] = Math.min(255, data[i] * 1.5);       // Boost red
        data[i + 1] = Math.min(255, data[i + 1] * 0.8); // Reduce green
        data[i + 2] = Math.min(255, data[i + 2] * 1.8); // Boost blue
      }
      break;

    case "invert":
      for (let i = 0; i < data.length; i += 4) {
        data[i] = 255 - data[i];
        data[i + 1] = 255 - data[i + 1];
        data[i + 2] = 255 - data[i + 2];
      }
      break;

    case "warm":
      for (let i = 0; i < data.length; i += 4) {
        data[i] = Math.min(255, data[i] + 25);        // More red
        data[i + 1] = Math.min(255, data[i + 1] + 10); // Slight green
        data[i + 2] = Math.max(0, data[i + 2] - 15);   // Less blue
      }
      break;

    case "cool":
      for (let i = 0; i < data.length; i += 4) {
        data[i] = Math.max(0, data[i] - 15);           // Less red
        data[i + 1] = Math.min(255, data[i + 1] + 5);  // Slight green
        data[i + 2] = Math.min(255, data[i + 2] + 25); // More blue
      }
      break;

    case "vintage":
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        data[i] = Math.min(255, r * 0.6 + g * 0.3 + b * 0.1 + 40);
        data[i + 1] = Math.min(255, r * 0.2 + g * 0.5 + b * 0.1 + 20);
        data[i + 2] = Math.min(255, r * 0.1 + g * 0.2 + b * 0.4 + 10);
      }
      break;
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

// ─── Brightness / Contrast / Saturation (Premium) ───────────

export interface AdjustmentParams {
  brightness: number;  // -100 to 100
  contrast: number;    // -100 to 100
  saturation: number;  // -100 to 100
}

/**
 * Apply brightness, contrast, and saturation adjustments.
 */
export function applyAdjustments(
  source: HTMLCanvasElement,
  params: AdjustmentParams
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(source, 0, 0);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;

  const brightnessOffset = (params.brightness / 100) * 255;
  const contrastFactor =
    (259 * (params.contrast + 255)) / (255 * (259 - params.contrast));
  const saturationFactor = 1 + params.saturation / 100;

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i], g = data[i + 1], b = data[i + 2];

    // Brightness
    r += brightnessOffset;
    g += brightnessOffset;
    b += brightnessOffset;

    // Contrast
    r = contrastFactor * (r - 128) + 128;
    g = contrastFactor * (g - 128) + 128;
    b = contrastFactor * (b - 128) + 128;

    // Saturation (desaturate/saturate via luminance)
    const gray = 0.299 * r + 0.587 * g + 0.114 * b;
    r = gray + saturationFactor * (r - gray);
    g = gray + saturationFactor * (g - gray);
    b = gray + saturationFactor * (b - gray);

    data[i] = Math.max(0, Math.min(255, r));
    data[i + 1] = Math.max(0, Math.min(255, g));
    data[i + 2] = Math.max(0, Math.min(255, b));
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

// ─── Crop to Shape (Premium) ─────────────────────────────────

export type CropShape = "circle" | "oval" | "diamond" | "hexagon";

/**
 * Crop the canvas to a geometric shape by masking.
 */
export function cropToShape(
  source: HTMLCanvasElement,
  shape: CropShape
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext("2d")!;
  const w = canvas.width;
  const h = canvas.height;
  const cx = w / 2;
  const cy = h / 2;

  // Draw shape mask
  ctx.beginPath();

  switch (shape) {
    case "circle": {
      const radius = Math.min(w, h) / 2;
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      break;
    }
    case "oval": {
      ctx.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2);
      break;
    }
    case "diamond": {
      ctx.moveTo(cx, 0);
      ctx.lineTo(w, cy);
      ctx.lineTo(cx, h);
      ctx.lineTo(0, cy);
      ctx.closePath();
      break;
    }
    case "hexagon": {
      const radius = Math.min(w, h) / 2;
      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 3) * i - Math.PI / 6;
        const x = cx + radius * Math.cos(angle);
        const y = cy + radius * Math.sin(angle);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      break;
    }
  }

  ctx.clip();
  ctx.drawImage(source, 0, 0);
  return canvas;
}

/**
 * Crop to a custom SVG path string.
 * The path is expected to be in the coordinate system of the canvas.
 */
export function cropToCustomPath(
  source: HTMLCanvasElement,
  svgPathData: string
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext("2d")!;

  const path = new Path2D(svgPathData);
  ctx.clip(path);
  ctx.drawImage(source, 0, 0);
  return canvas;
}

// ─── Erase Brush (Premium) ──────────────────────────────────

/**
 * Erase pixels at the given coordinates with the given brush radius.
 * Modifies the canvas in place and returns it.
 */
export function eraseBrushStroke(
  canvas: HTMLCanvasElement,
  points: { x: number; y: number }[],
  brushRadius: number
): HTMLCanvasElement {
  const ctx = canvas.getContext("2d")!;
  ctx.globalCompositeOperation = "destination-out";
  ctx.lineWidth = brushRadius * 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (points.length === 1) {
    // Single dot
    ctx.beginPath();
    ctx.arc(points[0].x, points[0].y, brushRadius, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Stroke path
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.stroke();
  }

  ctx.globalCompositeOperation = "source-over";
  return canvas;
}

/**
 * Touch-up brush for background removal: paint pixels transparent.
 * Same as erase but semantically distinct for the UI.
 */
export function touchUpBrushStroke(
  canvas: HTMLCanvasElement,
  points: { x: number; y: number }[],
  brushRadius: number
): HTMLCanvasElement {
  return eraseBrushStroke(canvas, points, brushRadius);
}

// ─── Accessories Overlay (Premium) ──────────────────────────

export interface AccessoryPlacement {
  accessoryImage: HTMLImageElement;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number; // degrees
}

/**
 * Overlay an accessory image (hat, glasses, speech bubble) onto the canvas.
 */
export function overlayAccessory(
  source: HTMLCanvasElement,
  placement: AccessoryPlacement
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext("2d")!;

  // Draw base image
  ctx.drawImage(source, 0, 0);

  // Draw accessory with rotation
  ctx.save();
  ctx.translate(
    placement.x + placement.width / 2,
    placement.y + placement.height / 2
  );
  ctx.rotate((placement.rotation * Math.PI) / 180);
  ctx.drawImage(
    placement.accessoryImage,
    -placement.width / 2,
    -placement.height / 2,
    placement.width,
    placement.height
  );
  ctx.restore();

  return canvas;
}

// ─── Composite Pipeline ─────────────────────────────────────

/**
 * Clone a canvas to avoid mutating the original.
 */
export function cloneCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(source, 0, 0);
  return canvas;
}
```

- [ ] **Step 2: Verify the module compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/lib/editor/canvas-operations.ts
git commit -m "feat(editor): add canvas manipulation utility library"
```

---

### Task 3: Editor State Management Hook

**Files:**
- Create: `src/hooks/use-nft-editor.ts`

- [ ] **Step 1: Create the editor state hook**

Create `src/hooks/use-nft-editor.ts`:
```ts
"use client";

import { create } from "zustand";
import type { NftItem } from "@/types";
import type { EditOperation } from "@/lib/editor/indexeddb";
import type {
  FilterType,
  CropShape,
  FlipDirection,
  AdjustmentParams,
  BorderParams,
  AccessoryPlacement,
} from "@/lib/editor/canvas-operations";

// ─── Types ───────────────────────────────────────────────────

export type EditorTool =
  | "background-removal"
  | "resize"
  | "rotate"
  | "flip"
  | "opacity"
  | "border"
  | "filters"
  | "crop-shape"
  | "accessories"
  | "brightness"
  | "erase"
  | null;

export interface EditorHistory {
  canvasDataUrl: string;
  operation: EditOperation;
}

export interface EditorState {
  // Current NFT being edited
  nft: NftItem | null;
  setNft: (nft: NftItem | null) => void;

  // Canvas state
  originalImageUrl: string | null;
  currentCanvasDataUrl: string | null;
  setOriginalImageUrl: (url: string) => void;
  setCurrentCanvasDataUrl: (dataUrl: string) => void;

  // Active tool
  activeTool: EditorTool;
  setActiveTool: (tool: EditorTool) => void;

  // Background removal
  bgRemovalLoading: boolean;
  setBgRemovalLoading: (loading: boolean) => void;
  bgRemoved: boolean;
  setBgRemoved: (removed: boolean) => void;

  // Touch-up brush (background removal manual mode)
  touchUpBrushActive: boolean;
  setTouchUpBrushActive: (active: boolean) => void;
  touchUpBrushSize: number;
  setTouchUpBrushSize: (size: number) => void;

  // Resize / Scale
  scale: number;
  setScale: (scale: number) => void;
  maintainAspectRatio: boolean;
  setMaintainAspectRatio: (maintain: boolean) => void;

  // Rotate
  rotation: number;
  setRotation: (degrees: number) => void;

  // Flip
  flippedH: boolean;
  flippedV: boolean;
  toggleFlipH: () => void;
  toggleFlipV: () => void;

  // Opacity
  opacity: number;
  setOpacity: (opacity: number) => void;

  // Border
  borderColor: string;
  borderThickness: number;
  setBorderColor: (color: string) => void;
  setBorderThickness: (thickness: number) => void;

  // Filters (Premium)
  activeFilter: FilterType | null;
  setActiveFilter: (filter: FilterType | null) => void;

  // Crop shape (Premium)
  cropShape: CropShape | null;
  setCropShape: (shape: CropShape | null) => void;
  customCropPath: string | null;
  setCustomCropPath: (path: string | null) => void;

  // Accessories (Premium)
  accessories: AccessoryPlacement[];
  addAccessory: (accessory: AccessoryPlacement) => void;
  removeAccessory: (index: number) => void;
  updateAccessory: (index: number, update: Partial<AccessoryPlacement>) => void;
  clearAccessories: () => void;

  // Brightness/Contrast/Saturation (Premium)
  adjustments: AdjustmentParams;
  setAdjustments: (adjustments: Partial<AdjustmentParams>) => void;

  // Erase brush (Premium)
  eraseBrushActive: boolean;
  setEraseBrushActive: (active: boolean) => void;
  eraseBrushSize: number;
  setEraseBrushSize: (size: number) => void;

  // History (undo/redo)
  history: EditorHistory[];
  historyIndex: number;
  pushHistory: (entry: EditorHistory) => void;
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;

  // Edit operations log
  editOperations: EditOperation[];
  addEditOperation: (op: EditOperation) => void;

  // Saving state
  isSaving: boolean;
  setIsSaving: (saving: boolean) => void;

  // Reset editor to initial state
  resetEditor: () => void;
}

// ─── Initial State Values ────────────────────────────────────

const initialState = {
  nft: null as NftItem | null,
  originalImageUrl: null as string | null,
  currentCanvasDataUrl: null as string | null,
  activeTool: null as EditorTool,
  bgRemovalLoading: false,
  bgRemoved: false,
  touchUpBrushActive: false,
  touchUpBrushSize: 20,
  scale: 1,
  maintainAspectRatio: true,
  rotation: 0,
  flippedH: false,
  flippedV: false,
  opacity: 100,
  borderColor: "#ffffff",
  borderThickness: 0,
  activeFilter: null as FilterType | null,
  cropShape: null as CropShape | null,
  customCropPath: null as string | null,
  accessories: [] as AccessoryPlacement[],
  adjustments: { brightness: 0, contrast: 0, saturation: 0 } as AdjustmentParams,
  eraseBrushActive: false,
  eraseBrushSize: 20,
  history: [] as EditorHistory[],
  historyIndex: -1,
  editOperations: [] as EditOperation[],
  isSaving: false,
};

// ─── Store ───────────────────────────────────────────────────

export const useNftEditorStore = create<EditorState>((set, get) => ({
  ...initialState,

  setNft: (nft) => set({ nft }),
  setOriginalImageUrl: (url) => set({ originalImageUrl: url }),
  setCurrentCanvasDataUrl: (dataUrl) => set({ currentCanvasDataUrl: dataUrl }),
  setActiveTool: (tool) => set({ activeTool: tool }),

  setBgRemovalLoading: (loading) => set({ bgRemovalLoading: loading }),
  setBgRemoved: (removed) => set({ bgRemoved: removed }),

  setTouchUpBrushActive: (active) => set({ touchUpBrushActive: active }),
  setTouchUpBrushSize: (size) => set({ touchUpBrushSize: size }),

  setScale: (scale) => set({ scale }),
  setMaintainAspectRatio: (maintain) => set({ maintainAspectRatio: maintain }),

  setRotation: (degrees) => set({ rotation: degrees }),

  toggleFlipH: () => set((s) => ({ flippedH: !s.flippedH })),
  toggleFlipV: () => set((s) => ({ flippedV: !s.flippedV })),

  setOpacity: (opacity) => set({ opacity }),

  setBorderColor: (color) => set({ borderColor: color }),
  setBorderThickness: (thickness) => set({ borderThickness: thickness }),

  setActiveFilter: (filter) => set({ activeFilter: filter }),

  setCropShape: (shape) => set({ cropShape: shape }),
  setCustomCropPath: (path) => set({ customCropPath: path }),

  addAccessory: (accessory) =>
    set((s) => ({ accessories: [...s.accessories, accessory] })),
  removeAccessory: (index) =>
    set((s) => ({ accessories: s.accessories.filter((_, i) => i !== index) })),
  updateAccessory: (index, update) =>
    set((s) => ({
      accessories: s.accessories.map((a, i) =>
        i === index ? { ...a, ...update } : a
      ),
    })),
  clearAccessories: () => set({ accessories: [] }),

  setAdjustments: (adjustments) =>
    set((s) => ({ adjustments: { ...s.adjustments, ...adjustments } })),

  setEraseBrushActive: (active) => set({ eraseBrushActive: active }),
  setEraseBrushSize: (size) => set({ eraseBrushSize: size }),

  pushHistory: (entry) =>
    set((s) => {
      // Truncate any redo history beyond current index
      const newHistory = s.history.slice(0, s.historyIndex + 1);
      newHistory.push(entry);
      // Keep max 30 history entries
      if (newHistory.length > 30) newHistory.shift();
      return {
        history: newHistory,
        historyIndex: newHistory.length - 1,
      };
    }),

  undo: () => {
    const state = get();
    if (state.historyIndex > 0) {
      const newIndex = state.historyIndex - 1;
      set({
        historyIndex: newIndex,
        currentCanvasDataUrl: state.history[newIndex].canvasDataUrl,
      });
    } else if (state.historyIndex === 0 && state.originalImageUrl) {
      // Undo to original image
      set({
        historyIndex: -1,
        currentCanvasDataUrl: state.originalImageUrl,
      });
    }
  },

  redo: () => {
    const state = get();
    if (state.historyIndex < state.history.length - 1) {
      const newIndex = state.historyIndex + 1;
      set({
        historyIndex: newIndex,
        currentCanvasDataUrl: state.history[newIndex].canvasDataUrl,
      });
    }
  },

  canUndo: () => {
    const state = get();
    return state.historyIndex >= 0;
  },

  canRedo: () => {
    const state = get();
    return state.historyIndex < state.history.length - 1;
  },

  addEditOperation: (op) =>
    set((s) => ({ editOperations: [...s.editOperations, op] })),

  setIsSaving: (saving) => set({ isSaving: saving }),

  resetEditor: () => set({ ...initialState }),
}));

// ─── Convenience Hook ────────────────────────────────────────

/**
 * Wrapper hook for the editor store.
 * Use this in components for cleaner imports.
 */
export function useNftEditor() {
  return useNftEditorStore();
}
```

- [ ] **Step 2: Verify the hook compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/hooks/use-nft-editor.ts
git commit -m "feat(editor): add editor state management hook with undo/redo"
```

---

### Task 4: Editor Canvas Component

**Files:**
- Create: `src/components/editor/editor-canvas.tsx`

- [ ] **Step 1: Create the editor canvas component**

Create `src/components/editor/editor-canvas.tsx`:
```tsx
"use client";

import { useRef, useEffect, useCallback, useState } from "react";
import { useNftEditorStore } from "@/hooks/use-nft-editor";
import {
  loadImage,
  imageToCanvas,
  canvasToBase64,
  cloneCanvas,
  rotateCanvas,
  flipCanvas,
  applyOpacity,
  applyBorder,
  scaleCanvas,
  applyFilter,
  applyAdjustments,
  cropToShape,
  cropToCustomPath,
  eraseBrushStroke,
  touchUpBrushStroke,
} from "@/lib/editor/canvas-operations";

interface EditorCanvasProps {
  className?: string;
}

export function EditorCanvas({ className }: EditorCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const isDrawingRef = useRef(false);
  const drawPointsRef = useRef<{ x: number; y: number }[]>([]);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });

  const {
    currentCanvasDataUrl,
    setCurrentCanvasDataUrl,
    originalImageUrl,
    activeTool,
    scale,
    rotation,
    flippedH,
    flippedV,
    opacity,
    borderColor,
    borderThickness,
    activeFilter,
    adjustments,
    cropShape,
    customCropPath,
    touchUpBrushActive,
    touchUpBrushSize,
    eraseBrushActive,
    eraseBrushSize,
    pushHistory,
    addEditOperation,
  } = useNftEditorStore();

  // ─── Render the current state to the visible canvas ────────

  const renderToCanvas = useCallback(async () => {
    const displayCanvas = canvasRef.current;
    if (!displayCanvas || !currentCanvasDataUrl) return;

    const container = containerRef.current;
    if (!container) return;

    try {
      const img = await loadImage(currentCanvasDataUrl);
      let workCanvas = imageToCanvas(img);

      // Apply non-destructive transforms for preview
      // These are applied in render order but do NOT modify the saved state
      // (the actual modifications happen when the user confirms a tool action)

      // Scale the canvas to fit the container while maintaining aspect ratio
      const containerWidth = container.clientWidth;
      const containerHeight = container.clientHeight;
      const imgAspect = workCanvas.width / workCanvas.height;
      const containerAspect = containerWidth / containerHeight;

      let displayWidth: number;
      let displayHeight: number;

      if (imgAspect > containerAspect) {
        displayWidth = containerWidth;
        displayHeight = containerWidth / imgAspect;
      } else {
        displayHeight = containerHeight;
        displayWidth = containerHeight * imgAspect;
      }

      displayCanvas.width = displayWidth;
      displayCanvas.height = displayHeight;
      setCanvasSize({ width: displayWidth, height: displayHeight });

      const ctx = displayCanvas.getContext("2d")!;
      ctx.clearRect(0, 0, displayWidth, displayHeight);

      // Draw checkerboard pattern for transparency
      drawCheckerboard(ctx, displayWidth, displayHeight);

      // Draw the image
      ctx.drawImage(workCanvas, 0, 0, displayWidth, displayHeight);
    } catch (error) {
      console.error("Failed to render canvas:", error);
    }
  }, [currentCanvasDataUrl]);

  useEffect(() => {
    renderToCanvas();
  }, [renderToCanvas]);

  // Re-render on container resize
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver(() => {
      renderToCanvas();
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, [renderToCanvas]);

  // ─── Brush drawing (touch-up and erase) ────────────────────

  const getCanvasPoint = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } | null => {
      const displayCanvas = canvasRef.current;
      if (!displayCanvas || !currentCanvasDataUrl) return null;

      const rect = displayCanvas.getBoundingClientRect();
      const scaleX = displayCanvas.width / rect.width;
      const scaleY = displayCanvas.height / rect.height;

      return {
        x: (clientX - rect.left) * scaleX,
        y: (clientY - rect.top) * scaleY,
      };
    },
    [currentCanvasDataUrl]
  );

  const isBrushMode =
    (activeTool === "background-removal" && touchUpBrushActive) ||
    (activeTool === "erase" && eraseBrushActive);

  const currentBrushSize =
    activeTool === "erase" ? eraseBrushSize : touchUpBrushSize;

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (!isBrushMode) return;
      e.preventDefault();
      isDrawingRef.current = true;
      const point = getCanvasPoint(e.clientX, e.clientY);
      if (point) {
        drawPointsRef.current = [point];

        // Draw a dot immediately for visual feedback
        const displayCanvas = canvasRef.current;
        if (displayCanvas) {
          const ctx = displayCanvas.getContext("2d")!;
          ctx.globalCompositeOperation = "destination-out";
          ctx.beginPath();
          ctx.arc(point.x, point.y, currentBrushSize / 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalCompositeOperation = "source-over";
        }
      }
    },
    [isBrushMode, getCanvasPoint, currentBrushSize]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!isDrawingRef.current || !isBrushMode) return;
      e.preventDefault();
      const point = getCanvasPoint(e.clientX, e.clientY);
      if (point) {
        drawPointsRef.current.push(point);

        // Draw on the visible canvas for immediate feedback
        const displayCanvas = canvasRef.current;
        if (displayCanvas) {
          const ctx = displayCanvas.getContext("2d")!;
          ctx.globalCompositeOperation = "destination-out";
          ctx.lineWidth = currentBrushSize;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";

          const points = drawPointsRef.current;
          if (points.length >= 2) {
            ctx.beginPath();
            ctx.moveTo(points[points.length - 2].x, points[points.length - 2].y);
            ctx.lineTo(point.x, point.y);
            ctx.stroke();
          }

          ctx.globalCompositeOperation = "source-over";
        }
      }
    },
    [isBrushMode, getCanvasPoint, currentBrushSize]
  );

  const handlePointerUp = useCallback(async () => {
    if (!isDrawingRef.current || !isBrushMode) return;
    isDrawingRef.current = false;

    const points = drawPointsRef.current;
    if (points.length === 0 || !currentCanvasDataUrl) return;

    try {
      // Apply the brush stroke to the actual image data
      const img = await loadImage(currentCanvasDataUrl);
      const workCanvas = imageToCanvas(img);

      // Scale points from display coordinates to image coordinates
      const displayCanvas = canvasRef.current;
      if (!displayCanvas) return;

      const scaleFactorX = workCanvas.width / displayCanvas.width;
      const scaleFactorY = workCanvas.height / displayCanvas.height;

      const scaledPoints = points.map((p) => ({
        x: p.x * scaleFactorX,
        y: p.y * scaleFactorY,
      }));

      const scaledBrushSize = currentBrushSize * Math.max(scaleFactorX, scaleFactorY);

      const brushFn =
        activeTool === "erase" ? eraseBrushStroke : touchUpBrushStroke;
      brushFn(workCanvas, scaledPoints, scaledBrushSize / 2);

      const newDataUrl = canvasToBase64(workCanvas);
      setCurrentCanvasDataUrl(newDataUrl);

      pushHistory({
        canvasDataUrl: newDataUrl,
        operation: {
          type: activeTool === "erase" ? "erase" : "background-removal",
          params: { pointCount: points.length, brushSize: currentBrushSize },
          timestamp: Date.now(),
        },
      });

      addEditOperation({
        type: activeTool === "erase" ? "erase" : "background-removal",
        params: { pointCount: points.length, brushSize: currentBrushSize },
        timestamp: Date.now(),
      });
    } catch (error) {
      console.error("Failed to apply brush stroke:", error);
    }

    drawPointsRef.current = [];
  }, [
    isBrushMode,
    currentCanvasDataUrl,
    activeTool,
    currentBrushSize,
    setCurrentCanvasDataUrl,
    pushHistory,
    addEditOperation,
  ]);

  // ─── Touch gesture handling (pinch-to-zoom for resize) ─────

  const [pinchDistance, setPinchDistance] = useState<number | null>(null);

  const handleTouchStart = useCallback(
    (e: React.TouchEvent) => {
      if (activeTool !== "resize" || e.touches.length !== 2) return;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      setPinchDistance(Math.sqrt(dx * dx + dy * dy));
    },
    [activeTool]
  );

  const handleTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (activeTool !== "resize" || e.touches.length !== 2 || !pinchDistance)
        return;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const newDistance = Math.sqrt(dx * dx + dy * dy);
      const pinchScale = newDistance / pinchDistance;

      // Clamp scale between 0.1 and 5.0
      const currentScale = useNftEditorStore.getState().scale;
      const newScale = Math.max(0.1, Math.min(5, currentScale * pinchScale));
      useNftEditorStore.getState().setScale(newScale);
      setPinchDistance(newDistance);
    },
    [activeTool, pinchDistance]
  );

  const handleTouchEnd = useCallback(() => {
    setPinchDistance(null);
  }, []);

  // ─── Render ────────────────────────────────────────────────

  return (
    <div
      ref={containerRef}
      className={`relative flex items-center justify-center overflow-hidden bg-neutral-900 ${className ?? ""}`}
      style={{ touchAction: isBrushMode ? "none" : "auto" }}
    >
      {currentCanvasDataUrl ? (
        <canvas
          ref={canvasRef}
          className="max-h-full max-w-full"
          style={{
            cursor: isBrushMode ? "crosshair" : "default",
            touchAction: isBrushMode ? "none" : "manipulation",
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        />
      ) : (
        <div className="flex flex-col items-center gap-2 text-muted-foreground">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            className="h-12 w-12"
          >
            <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
            <circle cx="9" cy="9" r="2" />
            <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
          </svg>
          <p className="text-sm">Select an NFT to edit</p>
        </div>
      )}

      {/* Brush size indicator */}
      {isBrushMode && (
        <div className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-black/60 px-3 py-1 text-xs text-white">
          Brush: {currentBrushSize}px
        </div>
      )}
    </div>
  );
}

// ─── Helpers ─────────────────────────────────────────────────

function drawCheckerboard(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
) {
  const size = 8;
  const colors = ["#1a1a1a", "#2a2a2a"];
  for (let y = 0; y < height; y += size) {
    for (let x = 0; x < width; x += size) {
      ctx.fillStyle = colors[((x / size + y / size) % 2) | 0];
      ctx.fillRect(x, y, size, size);
    }
  }
}
```

- [ ] **Step 2: Verify the component compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/editor/editor-canvas.tsx
git commit -m "feat(editor): add canvas editing surface with brush support and pinch-to-zoom"
```

---

### Task 5: Free Tool Components (Background Removal, Resize, Rotate, Flip, Opacity, Border)

**Files:**
- Create: `src/components/editor/tools/background-removal.tsx`
- Create: `src/components/editor/tools/resize-tool.tsx`
- Create: `src/components/editor/tools/rotate-tool.tsx`
- Create: `src/components/editor/tools/flip-tool.tsx`
- Create: `src/components/editor/tools/opacity-tool.tsx`
- Create: `src/components/editor/tools/border-tool.tsx`

- [ ] **Step 1: Create the background removal tool**

Create `src/components/editor/tools/background-removal.tsx`:
```tsx
"use client";

import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useNftEditorStore } from "@/hooks/use-nft-editor";
import { loadImage, imageToCanvas, canvasToBase64 } from "@/lib/editor/canvas-operations";
import { toast } from "sonner";

export function BackgroundRemovalTool() {
  const {
    currentCanvasDataUrl,
    setCurrentCanvasDataUrl,
    bgRemovalLoading,
    setBgRemovalLoading,
    bgRemoved,
    setBgRemoved,
    touchUpBrushActive,
    setTouchUpBrushActive,
    touchUpBrushSize,
    setTouchUpBrushSize,
    pushHistory,
    addEditOperation,
  } = useNftEditorStore();

  const handleAutoRemove = useCallback(async () => {
    if (!currentCanvasDataUrl) return;

    setBgRemovalLoading(true);
    try {
      // Send to FastAPI background removal endpoint
      const response = await fetch("/api/background-removal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: currentCanvasDataUrl }),
      });

      if (!response.ok) {
        throw new Error(`Background removal failed: ${response.statusText}`);
      }

      const data = await response.json();
      const resultDataUrl = data.image as string;

      setCurrentCanvasDataUrl(resultDataUrl);
      setBgRemoved(true);

      pushHistory({
        canvasDataUrl: resultDataUrl,
        operation: {
          type: "background-removal",
          params: { method: "auto" },
          timestamp: Date.now(),
        },
      });

      addEditOperation({
        type: "background-removal",
        params: { method: "auto" },
        timestamp: Date.now(),
      });

      toast.success("Background removed successfully");
    } catch (error) {
      console.error("Background removal error:", error);
      toast.error("Failed to remove background. Please try again.");
    } finally {
      setBgRemovalLoading(false);
    }
  }, [
    currentCanvasDataUrl,
    setCurrentCanvasDataUrl,
    setBgRemovalLoading,
    setBgRemoved,
    pushHistory,
    addEditOperation,
  ]);

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Background Removal</h3>
        <p className="text-xs text-muted-foreground">
          One-tap auto-remove or use the brush for manual touch-ups.
        </p>
      </div>

      {/* Auto-remove button */}
      <Button
        onClick={handleAutoRemove}
        disabled={bgRemovalLoading || !currentCanvasDataUrl}
        className="w-full"
      >
        {bgRemovalLoading ? (
          <span className="flex items-center gap-2">
            <LoadingSpinner />
            Removing...
          </span>
        ) : bgRemoved ? (
          "Re-run Auto Remove"
        ) : (
          "Auto Remove Background"
        )}
      </Button>

      {/* Manual touch-up section */}
      <div className="flex flex-col gap-3 border-t border-border pt-3">
        <div className="flex items-center justify-between">
          <span className="text-sm">Manual Touch-up Brush</span>
          <Button
            variant={touchUpBrushActive ? "default" : "outline"}
            size="sm"
            onClick={() => setTouchUpBrushActive(!touchUpBrushActive)}
          >
            {touchUpBrushActive ? "Active" : "Enable"}
          </Button>
        </div>

        {touchUpBrushActive && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Brush Size</span>
              <span className="text-xs font-mono">{touchUpBrushSize}px</span>
            </div>
            <Slider
              min={5}
              max={100}
              step={1}
              value={[touchUpBrushSize]}
              onValueChange={([v]) => setTouchUpBrushSize(v)}
            />
            <p className="text-xs text-muted-foreground">
              Draw on the image to erase remaining background.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function LoadingSpinner() {
  return (
    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
      />
    </svg>
  );
}
```

- [ ] **Step 2: Create the resize tool**

Create `src/components/editor/tools/resize-tool.tsx`:
```tsx
"use client";

import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useNftEditorStore } from "@/hooks/use-nft-editor";
import {
  loadImage,
  imageToCanvas,
  scaleCanvas,
  canvasToBase64,
} from "@/lib/editor/canvas-operations";
import { toast } from "sonner";

export function ResizeTool() {
  const {
    currentCanvasDataUrl,
    setCurrentCanvasDataUrl,
    scale,
    setScale,
    maintainAspectRatio,
    setMaintainAspectRatio,
    pushHistory,
    addEditOperation,
  } = useNftEditorStore();

  const handleApply = useCallback(async () => {
    if (!currentCanvasDataUrl || scale === 1) return;

    try {
      const img = await loadImage(currentCanvasDataUrl);
      const sourceCanvas = imageToCanvas(img);
      const resized = scaleCanvas(sourceCanvas, scale);
      const newDataUrl = canvasToBase64(resized);

      setCurrentCanvasDataUrl(newDataUrl);
      setScale(1); // Reset scale slider after applying

      pushHistory({
        canvasDataUrl: newDataUrl,
        operation: {
          type: "resize",
          params: { scale, maintainAspectRatio },
          timestamp: Date.now(),
        },
      });

      addEditOperation({
        type: "resize",
        params: { scale, maintainAspectRatio },
        timestamp: Date.now(),
      });

      toast.success("Resize applied");
    } catch (error) {
      console.error("Resize error:", error);
      toast.error("Failed to resize image");
    }
  }, [
    currentCanvasDataUrl,
    scale,
    maintainAspectRatio,
    setCurrentCanvasDataUrl,
    setScale,
    pushHistory,
    addEditOperation,
  ]);

  const scalePercent = Math.round(scale * 100);

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Resize & Scale</h3>
        <p className="text-xs text-muted-foreground">
          Pinch-to-zoom on mobile or use the slider below.
        </p>
      </div>

      {/* Scale slider */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">Scale</span>
          <span className="text-xs font-mono">{scalePercent}%</span>
        </div>
        <Slider
          min={10}
          max={500}
          step={5}
          value={[scalePercent]}
          onValueChange={([v]) => setScale(v / 100)}
        />
      </div>

      {/* Aspect ratio toggle */}
      <div className="flex items-center justify-between">
        <span className="text-sm">Lock Aspect Ratio</span>
        <Button
          variant={maintainAspectRatio ? "default" : "outline"}
          size="sm"
          onClick={() => setMaintainAspectRatio(!maintainAspectRatio)}
        >
          {maintainAspectRatio ? "Locked" : "Unlocked"}
        </Button>
      </div>

      {/* Quick scale presets */}
      <div className="flex gap-2">
        {[25, 50, 75, 100, 150, 200].map((preset) => (
          <Button
            key={preset}
            variant={scalePercent === preset ? "default" : "outline"}
            size="sm"
            className="flex-1 text-xs"
            onClick={() => setScale(preset / 100)}
          >
            {preset}%
          </Button>
        ))}
      </div>

      {/* Apply button */}
      <Button
        onClick={handleApply}
        disabled={scale === 1 || !currentCanvasDataUrl}
        className="w-full"
      >
        Apply Resize
      </Button>
    </div>
  );
}
```

- [ ] **Step 3: Create the rotate tool**

Create `src/components/editor/tools/rotate-tool.tsx`:
```tsx
"use client";

import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useNftEditorStore } from "@/hooks/use-nft-editor";
import {
  loadImage,
  imageToCanvas,
  rotateCanvas,
  canvasToBase64,
} from "@/lib/editor/canvas-operations";
import { toast } from "sonner";

export function RotateTool() {
  const {
    currentCanvasDataUrl,
    setCurrentCanvasDataUrl,
    rotation,
    setRotation,
    pushHistory,
    addEditOperation,
  } = useNftEditorStore();

  const handleApply = useCallback(async () => {
    if (!currentCanvasDataUrl || rotation === 0) return;

    try {
      const img = await loadImage(currentCanvasDataUrl);
      const sourceCanvas = imageToCanvas(img);
      const rotated = rotateCanvas(sourceCanvas, rotation);
      const newDataUrl = canvasToBase64(rotated);

      setCurrentCanvasDataUrl(newDataUrl);
      setRotation(0); // Reset after applying

      pushHistory({
        canvasDataUrl: newDataUrl,
        operation: {
          type: "rotate",
          params: { degrees: rotation },
          timestamp: Date.now(),
        },
      });

      addEditOperation({
        type: "rotate",
        params: { degrees: rotation },
        timestamp: Date.now(),
      });

      toast.success("Rotation applied");
    } catch (error) {
      console.error("Rotate error:", error);
      toast.error("Failed to rotate image");
    }
  }, [
    currentCanvasDataUrl,
    rotation,
    setCurrentCanvasDataUrl,
    setRotation,
    pushHistory,
    addEditOperation,
  ]);

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Rotate</h3>
        <p className="text-xs text-muted-foreground">
          Free rotation or snap to 90-degree increments.
        </p>
      </div>

      {/* Free rotation slider */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">Angle</span>
          <span className="text-xs font-mono">{rotation}deg</span>
        </div>
        <Slider
          min={-180}
          max={180}
          step={1}
          value={[rotation]}
          onValueChange={([v]) => setRotation(v)}
        />
      </div>

      {/* 90-degree snap buttons */}
      <div className="grid grid-cols-4 gap-2">
        <Button
          variant="outline"
          size="sm"
          className="text-xs"
          onClick={() => setRotation(0)}
        >
          0
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="text-xs"
          onClick={() => setRotation(90)}
        >
          90
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="text-xs"
          onClick={() => setRotation(180)}
        >
          180
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="text-xs"
          onClick={() => setRotation(270)}
        >
          270
        </Button>
      </div>

      {/* Quick rotate buttons */}
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={() => setRotation(((rotation - 90) % 360 + 360) % 360)}
        >
          <RotateCcwIcon className="mr-1 h-4 w-4" />
          -90
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={() => setRotation((rotation + 90) % 360)}
        >
          <RotateCwIcon className="mr-1 h-4 w-4" />
          +90
        </Button>
      </div>

      {/* Apply button */}
      <Button
        onClick={handleApply}
        disabled={rotation === 0 || !currentCanvasDataUrl}
        className="w-full"
      >
        Apply Rotation
      </Button>
    </div>
  );
}

function RotateCcwIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  );
}

function RotateCwIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M21 12a9 9 0 1 1-9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
    </svg>
  );
}
```

- [ ] **Step 4: Create the flip tool**

Create `src/components/editor/tools/flip-tool.tsx`:
```tsx
"use client";

import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { useNftEditorStore } from "@/hooks/use-nft-editor";
import {
  loadImage,
  imageToCanvas,
  flipCanvas,
  canvasToBase64,
} from "@/lib/editor/canvas-operations";
import { toast } from "sonner";

export function FlipTool() {
  const {
    currentCanvasDataUrl,
    setCurrentCanvasDataUrl,
    flippedH,
    flippedV,
    toggleFlipH,
    toggleFlipV,
    pushHistory,
    addEditOperation,
  } = useNftEditorStore();

  const handleFlip = useCallback(
    async (direction: "horizontal" | "vertical") => {
      if (!currentCanvasDataUrl) return;

      try {
        const img = await loadImage(currentCanvasDataUrl);
        const sourceCanvas = imageToCanvas(img);
        const flipped = flipCanvas(sourceCanvas, direction);
        const newDataUrl = canvasToBase64(flipped);

        setCurrentCanvasDataUrl(newDataUrl);

        if (direction === "horizontal") toggleFlipH();
        else toggleFlipV();

        pushHistory({
          canvasDataUrl: newDataUrl,
          operation: {
            type: "flip",
            params: { direction },
            timestamp: Date.now(),
          },
        });

        addEditOperation({
          type: "flip",
          params: { direction },
          timestamp: Date.now(),
        });

        toast.success(`Flipped ${direction}`);
      } catch (error) {
        console.error("Flip error:", error);
        toast.error("Failed to flip image");
      }
    },
    [
      currentCanvasDataUrl,
      setCurrentCanvasDataUrl,
      toggleFlipH,
      toggleFlipV,
      pushHistory,
      addEditOperation,
    ]
  );

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Flip</h3>
        <p className="text-xs text-muted-foreground">
          Mirror the image horizontally or vertically. Applied immediately.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Button
          variant={flippedH ? "default" : "outline"}
          onClick={() => handleFlip("horizontal")}
          disabled={!currentCanvasDataUrl}
          className="flex flex-col items-center gap-2 py-6"
        >
          <FlipHorizontalIcon className="h-8 w-8" />
          <span className="text-xs">Horizontal</span>
        </Button>

        <Button
          variant={flippedV ? "default" : "outline"}
          onClick={() => handleFlip("vertical")}
          disabled={!currentCanvasDataUrl}
          className="flex flex-col items-center gap-2 py-6"
        >
          <FlipVerticalIcon className="h-8 w-8" />
          <span className="text-xs">Vertical</span>
        </Button>
      </div>
    </div>
  );
}

function FlipHorizontalIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M8 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h3" />
      <path d="M16 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3" />
      <path d="M12 20v2" />
      <path d="M12 14v2" />
      <path d="M12 8v2" />
      <path d="M12 2v2" />
    </svg>
  );
}

function FlipVerticalIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M3 8V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3" />
      <path d="M3 16v3a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3" />
      <path d="M20 12h2" />
      <path d="M14 12h2" />
      <path d="M8 12h2" />
      <path d="M2 12h2" />
    </svg>
  );
}
```

- [ ] **Step 5: Create the opacity tool**

Create `src/components/editor/tools/opacity-tool.tsx`:
```tsx
"use client";

import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useNftEditorStore } from "@/hooks/use-nft-editor";
import {
  loadImage,
  imageToCanvas,
  applyOpacity,
  canvasToBase64,
} from "@/lib/editor/canvas-operations";
import { toast } from "sonner";

export function OpacityTool() {
  const {
    currentCanvasDataUrl,
    setCurrentCanvasDataUrl,
    opacity,
    setOpacity,
    pushHistory,
    addEditOperation,
  } = useNftEditorStore();

  const handleApply = useCallback(async () => {
    if (!currentCanvasDataUrl || opacity === 100) return;

    try {
      const img = await loadImage(currentCanvasDataUrl);
      const sourceCanvas = imageToCanvas(img);
      const result = applyOpacity(sourceCanvas, opacity);
      const newDataUrl = canvasToBase64(result);

      setCurrentCanvasDataUrl(newDataUrl);
      setOpacity(100); // Reset after applying

      pushHistory({
        canvasDataUrl: newDataUrl,
        operation: {
          type: "opacity",
          params: { opacity },
          timestamp: Date.now(),
        },
      });

      addEditOperation({
        type: "opacity",
        params: { opacity },
        timestamp: Date.now(),
      });

      toast.success(`Opacity set to ${opacity}%`);
    } catch (error) {
      console.error("Opacity error:", error);
      toast.error("Failed to apply opacity");
    }
  }, [
    currentCanvasDataUrl,
    opacity,
    setCurrentCanvasDataUrl,
    setOpacity,
    pushHistory,
    addEditOperation,
  ]);

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Opacity</h3>
        <p className="text-xs text-muted-foreground">
          Control the transparency of the NFT image (0% = fully transparent).
        </p>
      </div>

      {/* Opacity slider */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">Opacity</span>
          <span className="text-xs font-mono">{opacity}%</span>
        </div>
        <Slider
          min={0}
          max={100}
          step={1}
          value={[opacity]}
          onValueChange={([v]) => setOpacity(v)}
        />
      </div>

      {/* Preset buttons */}
      <div className="flex gap-2">
        {[25, 50, 75, 100].map((preset) => (
          <Button
            key={preset}
            variant={opacity === preset ? "default" : "outline"}
            size="sm"
            className="flex-1 text-xs"
            onClick={() => setOpacity(preset)}
          >
            {preset}%
          </Button>
        ))}
      </div>

      {/* Preview indicator */}
      <div className="flex items-center gap-3">
        <div
          className="h-10 w-10 rounded border border-border bg-primary"
          style={{ opacity: opacity / 100 }}
        />
        <span className="text-xs text-muted-foreground">
          Preview of opacity level
        </span>
      </div>

      {/* Apply button */}
      <Button
        onClick={handleApply}
        disabled={opacity === 100 || !currentCanvasDataUrl}
        className="w-full"
      >
        Apply Opacity
      </Button>
    </div>
  );
}
```

- [ ] **Step 6: Create the border tool**

Create `src/components/editor/tools/border-tool.tsx`:
```tsx
"use client";

import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useNftEditorStore } from "@/hooks/use-nft-editor";
import {
  loadImage,
  imageToCanvas,
  applyBorder,
  canvasToBase64,
} from "@/lib/editor/canvas-operations";
import { toast } from "sonner";

const PRESET_COLORS = [
  "#ffffff",
  "#000000",
  "#ef4444",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
  "#06b6d4",
];

export function BorderTool() {
  const {
    currentCanvasDataUrl,
    setCurrentCanvasDataUrl,
    borderColor,
    borderThickness,
    setBorderColor,
    setBorderThickness,
    pushHistory,
    addEditOperation,
  } = useNftEditorStore();

  const handleApply = useCallback(async () => {
    if (!currentCanvasDataUrl || borderThickness === 0) return;

    try {
      const img = await loadImage(currentCanvasDataUrl);
      const sourceCanvas = imageToCanvas(img);
      const result = applyBorder(sourceCanvas, {
        color: borderColor,
        thickness: borderThickness,
      });
      const newDataUrl = canvasToBase64(result);

      setCurrentCanvasDataUrl(newDataUrl);
      setBorderThickness(0); // Reset after applying

      pushHistory({
        canvasDataUrl: newDataUrl,
        operation: {
          type: "border",
          params: { color: borderColor, thickness: borderThickness },
          timestamp: Date.now(),
        },
      });

      addEditOperation({
        type: "border",
        params: { color: borderColor, thickness: borderThickness },
        timestamp: Date.now(),
      });

      toast.success("Border applied");
    } catch (error) {
      console.error("Border error:", error);
      toast.error("Failed to apply border");
    }
  }, [
    currentCanvasDataUrl,
    borderColor,
    borderThickness,
    setCurrentCanvasDataUrl,
    setBorderThickness,
    pushHistory,
    addEditOperation,
  ]);

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Border / Outline</h3>
        <p className="text-xs text-muted-foreground">
          Add a colored outline around the non-transparent parts of the image.
        </p>
      </div>

      {/* Thickness slider */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">Thickness</span>
          <span className="text-xs font-mono">{borderThickness}px</span>
        </div>
        <Slider
          min={0}
          max={50}
          step={1}
          value={[borderThickness]}
          onValueChange={([v]) => setBorderThickness(v)}
        />
      </div>

      {/* Color picker */}
      <div className="flex flex-col gap-2">
        <span className="text-xs text-muted-foreground">Color</span>
        <div className="flex flex-wrap gap-2">
          {PRESET_COLORS.map((color) => (
            <button
              key={color}
              className={`h-8 w-8 rounded-full border-2 transition-transform ${
                borderColor === color
                  ? "scale-110 border-white"
                  : "border-transparent hover:scale-105"
              }`}
              style={{ backgroundColor: color }}
              onClick={() => setBorderColor(color)}
              aria-label={`Select color ${color}`}
            />
          ))}
        </div>

        {/* Custom color input */}
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={borderColor}
            onChange={(e) => setBorderColor(e.target.value)}
            className="h-8 w-8 cursor-pointer rounded border-0 bg-transparent"
          />
          <span className="text-xs font-mono text-muted-foreground">
            {borderColor}
          </span>
        </div>
      </div>

      {/* Preview */}
      {borderThickness > 0 && (
        <div className="flex items-center justify-center rounded-lg bg-neutral-800 p-4">
          <div
            className="h-16 w-16 rounded-lg bg-primary"
            style={{
              boxShadow: `0 0 0 ${borderThickness}px ${borderColor}`,
            }}
          />
        </div>
      )}

      {/* Apply button */}
      <Button
        onClick={handleApply}
        disabled={borderThickness === 0 || !currentCanvasDataUrl}
        className="w-full"
      >
        Apply Border
      </Button>
    </div>
  );
}
```

- [ ] **Step 7: Verify all free tool components compile**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 8: Commit**

```bash
git add src/components/editor/tools/background-removal.tsx src/components/editor/tools/resize-tool.tsx src/components/editor/tools/rotate-tool.tsx src/components/editor/tools/flip-tool.tsx src/components/editor/tools/opacity-tool.tsx src/components/editor/tools/border-tool.tsx
git commit -m "feat(editor): add free tool components (bg removal, resize, rotate, flip, opacity, border)"
```

---

### Task 6: Premium Tool Components (Filters, Crop Shape, Accessories, Brightness, Erase)

**Files:**
- Create: `src/components/editor/tools/filters-tool.tsx`
- Create: `src/components/editor/tools/crop-shape-tool.tsx`
- Create: `src/components/editor/tools/accessories-tool.tsx`
- Create: `src/components/editor/tools/brightness-tool.tsx`
- Create: `src/components/editor/tools/erase-tool.tsx`

- [ ] **Step 1: Create the color filters tool**

Create `src/components/editor/tools/filters-tool.tsx`:
```tsx
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useNftEditorStore } from "@/hooks/use-nft-editor";
import {
  loadImage,
  imageToCanvas,
  applyFilter,
  canvasToBase64,
} from "@/lib/editor/canvas-operations";
import type { FilterType } from "@/lib/editor/canvas-operations";
import { toast } from "sonner";

const FILTERS: { type: FilterType; label: string }[] = [
  { type: "grayscale", label: "Grayscale" },
  { type: "sepia", label: "Sepia" },
  { type: "neon", label: "Neon" },
  { type: "invert", label: "Invert" },
  { type: "warm", label: "Warm" },
  { type: "cool", label: "Cool" },
  { type: "vintage", label: "Vintage" },
];

export function FiltersTool() {
  const {
    currentCanvasDataUrl,
    setCurrentCanvasDataUrl,
    activeFilter,
    setActiveFilter,
    pushHistory,
    addEditOperation,
  } = useNftEditorStore();

  const [previews, setPreviews] = useState<Record<string, string>>({});
  const previewsGenerated = useRef(false);

  // Generate thumbnail previews for each filter
  useEffect(() => {
    if (!currentCanvasDataUrl || previewsGenerated.current) return;

    const generatePreviews = async () => {
      try {
        const img = await loadImage(currentCanvasDataUrl);
        // Use a small thumbnail for previews (performance)
        const thumbSize = 64;
        const aspect = img.naturalWidth / img.naturalHeight;
        const thumbW = aspect > 1 ? thumbSize : Math.round(thumbSize * aspect);
        const thumbH = aspect > 1 ? Math.round(thumbSize / aspect) : thumbSize;
        const thumbCanvas = imageToCanvas(img, thumbW, thumbH);

        const newPreviews: Record<string, string> = {};
        for (const filter of FILTERS) {
          const filtered = applyFilter(thumbCanvas, filter.type);
          newPreviews[filter.type] = canvasToBase64(filtered);
        }
        setPreviews(newPreviews);
        previewsGenerated.current = true;
      } catch (error) {
        console.error("Failed to generate filter previews:", error);
      }
    };

    generatePreviews();
  }, [currentCanvasDataUrl]);

  const handleApply = useCallback(async () => {
    if (!currentCanvasDataUrl || !activeFilter) return;

    try {
      const img = await loadImage(currentCanvasDataUrl);
      const sourceCanvas = imageToCanvas(img);
      const filtered = applyFilter(sourceCanvas, activeFilter);
      const newDataUrl = canvasToBase64(filtered);

      setCurrentCanvasDataUrl(newDataUrl);
      setActiveFilter(null);
      previewsGenerated.current = false; // Regenerate previews for new base

      pushHistory({
        canvasDataUrl: newDataUrl,
        operation: {
          type: "filter",
          params: { filterType: activeFilter },
          timestamp: Date.now(),
        },
      });

      addEditOperation({
        type: "filter",
        params: { filterType: activeFilter },
        timestamp: Date.now(),
      });

      toast.success(`${activeFilter} filter applied`);
    } catch (error) {
      console.error("Filter error:", error);
      toast.error("Failed to apply filter");
    }
  }, [
    currentCanvasDataUrl,
    activeFilter,
    setCurrentCanvasDataUrl,
    setActiveFilter,
    pushHistory,
    addEditOperation,
  ]);

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-medium">Color Filters</h3>
        <Badge variant="secondary" className="text-xs">
          Premium
        </Badge>
      </div>
      <p className="text-xs text-muted-foreground">
        Apply artistic color filters to your NFT image.
      </p>

      {/* Filter grid */}
      <div className="grid grid-cols-4 gap-2">
        {FILTERS.map((filter) => (
          <button
            key={filter.type}
            className={`flex flex-col items-center gap-1 rounded-lg border p-2 transition-colors ${
              activeFilter === filter.type
                ? "border-primary bg-primary/10"
                : "border-border hover:border-muted-foreground"
            }`}
            onClick={() =>
              setActiveFilter(activeFilter === filter.type ? null : filter.type)
            }
          >
            <div className="h-12 w-12 overflow-hidden rounded bg-neutral-800">
              {previews[filter.type] ? (
                <img
                  src={previews[filter.type]}
                  alt={filter.label}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <div className="h-3 w-3 animate-pulse rounded-full bg-muted" />
                </div>
              )}
            </div>
            <span className="text-[10px]">{filter.label}</span>
          </button>
        ))}
      </div>

      {/* Apply button */}
      <Button
        onClick={handleApply}
        disabled={!activeFilter || !currentCanvasDataUrl}
        className="w-full"
      >
        Apply {activeFilter ? FILTERS.find((f) => f.type === activeFilter)?.label : "Filter"}
      </Button>
    </div>
  );
}
```

- [ ] **Step 2: Create the crop-to-shape tool**

Create `src/components/editor/tools/crop-shape-tool.tsx`:
```tsx
"use client";

import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useNftEditorStore } from "@/hooks/use-nft-editor";
import {
  loadImage,
  imageToCanvas,
  cropToShape,
  canvasToBase64,
} from "@/lib/editor/canvas-operations";
import type { CropShape } from "@/lib/editor/canvas-operations";
import { toast } from "sonner";

const SHAPES: { type: CropShape; label: string; icon: React.ReactNode }[] = [
  {
    type: "circle",
    label: "Circle",
    icon: (
      <svg viewBox="0 0 40 40" className="h-10 w-10">
        <circle cx="20" cy="20" r="18" fill="none" stroke="currentColor" strokeWidth="2" />
      </svg>
    ),
  },
  {
    type: "oval",
    label: "Oval",
    icon: (
      <svg viewBox="0 0 40 40" className="h-10 w-10">
        <ellipse cx="20" cy="20" rx="18" ry="13" fill="none" stroke="currentColor" strokeWidth="2" />
      </svg>
    ),
  },
  {
    type: "diamond",
    label: "Diamond",
    icon: (
      <svg viewBox="0 0 40 40" className="h-10 w-10">
        <polygon points="20,2 38,20 20,38 2,20" fill="none" stroke="currentColor" strokeWidth="2" />
      </svg>
    ),
  },
  {
    type: "hexagon",
    label: "Hexagon",
    icon: (
      <svg viewBox="0 0 40 40" className="h-10 w-10">
        <polygon
          points="20,2 36.32,11 36.32,29 20,38 3.68,29 3.68,11"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
      </svg>
    ),
  },
];

export function CropShapeTool() {
  const {
    currentCanvasDataUrl,
    setCurrentCanvasDataUrl,
    cropShape,
    setCropShape,
    pushHistory,
    addEditOperation,
  } = useNftEditorStore();

  const handleApply = useCallback(async () => {
    if (!currentCanvasDataUrl || !cropShape) return;

    try {
      const img = await loadImage(currentCanvasDataUrl);
      const sourceCanvas = imageToCanvas(img);
      const cropped = cropToShape(sourceCanvas, cropShape);
      const newDataUrl = canvasToBase64(cropped);

      setCurrentCanvasDataUrl(newDataUrl);
      setCropShape(null);

      pushHistory({
        canvasDataUrl: newDataUrl,
        operation: {
          type: "crop-shape",
          params: { shape: cropShape },
          timestamp: Date.now(),
        },
      });

      addEditOperation({
        type: "crop-shape",
        params: { shape: cropShape },
        timestamp: Date.now(),
      });

      toast.success(`Cropped to ${cropShape}`);
    } catch (error) {
      console.error("Crop shape error:", error);
      toast.error("Failed to crop to shape");
    }
  }, [
    currentCanvasDataUrl,
    cropShape,
    setCurrentCanvasDataUrl,
    setCropShape,
    pushHistory,
    addEditOperation,
  ]);

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-medium">Crop to Shape</h3>
        <Badge variant="secondary" className="text-xs">
          Premium
        </Badge>
      </div>
      <p className="text-xs text-muted-foreground">
        Crop the image into a geometric shape. Transparent areas outside the shape.
      </p>

      {/* Shape selection grid */}
      <div className="grid grid-cols-4 gap-3">
        {SHAPES.map((shape) => (
          <button
            key={shape.type}
            className={`flex flex-col items-center gap-1.5 rounded-lg border p-3 transition-colors ${
              cropShape === shape.type
                ? "border-primary bg-primary/10 text-primary"
                : "border-border text-muted-foreground hover:border-muted-foreground hover:text-foreground"
            }`}
            onClick={() =>
              setCropShape(cropShape === shape.type ? null : shape.type)
            }
          >
            {shape.icon}
            <span className="text-[10px]">{shape.label}</span>
          </button>
        ))}
      </div>

      {/* Apply button */}
      <Button
        onClick={handleApply}
        disabled={!cropShape || !currentCanvasDataUrl}
        className="w-full"
      >
        Apply {cropShape ? SHAPES.find((s) => s.type === cropShape)?.label : "Shape"} Crop
      </Button>
    </div>
  );
}
```

- [ ] **Step 3: Create the accessories overlay tool**

Create `src/components/editor/tools/accessories-tool.tsx`:
```tsx
"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { useNftEditorStore } from "@/hooks/use-nft-editor";
import {
  loadImage,
  imageToCanvas,
  overlayAccessory,
  canvasToBase64,
} from "@/lib/editor/canvas-operations";
import type { AccessoryPlacement } from "@/lib/editor/canvas-operations";
import { toast } from "sonner";

// Built-in accessory definitions using inline SVG data URIs.
// These are simple vector accessories encoded as data URIs.
const ACCESSORY_CATEGORIES = [
  {
    name: "Hats",
    items: [
      {
        id: "tophat",
        label: "Top Hat",
        svgDataUri: `data:image/svg+xml,${encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80"><rect x="15" y="50" width="70" height="8" rx="4" fill="%23333"/><rect x="25" y="10" width="50" height="45" rx="3" fill="%23222"/><rect x="20" y="48" width="60" height="10" rx="2" fill="%23333"/><rect x="35" y="45" width="30" height="5" fill="%23c4a747"/></svg>'
        )}`,
      },
      {
        id: "crown",
        label: "Crown",
        svgDataUri: `data:image/svg+xml,${encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 70"><polygon points="10,60 20,15 35,40 50,5 65,40 80,15 90,60" fill="%23f5c518" stroke="%23c4a020" stroke-width="2"/><rect x="10" y="55" width="80" height="12" rx="3" fill="%23f5c518" stroke="%23c4a020" stroke-width="2"/><circle cx="50" cy="60" r="4" fill="%23e74c3c"/><circle cx="30" cy="60" r="3" fill="%233498db"/><circle cx="70" cy="60" r="3" fill="%232ecc71"/></svg>'
        )}`,
      },
      {
        id: "party",
        label: "Party Hat",
        svgDataUri: `data:image/svg+xml,${encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 90"><polygon points="50,5 20,80 80,80" fill="%239b59b6"/><polygon points="50,5 20,80 80,80" fill="url(%23stripes)" opacity="0.3"/><circle cx="50" cy="5" r="6" fill="%23f39c12"/><ellipse cx="50" cy="80" rx="35" ry="5" fill="%239b59b6"/><defs><pattern id="stripes" width="10" height="10" patternUnits="userSpaceOnUse"><line x1="0" y1="0" x2="10" y2="10" stroke="%23fff" stroke-width="2"/></pattern></defs></svg>'
        )}`,
      },
    ],
  },
  {
    name: "Glasses",
    items: [
      {
        id: "sunglasses",
        label: "Sunglasses",
        svgDataUri: `data:image/svg+xml,${encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 50"><ellipse cx="35" cy="28" rx="25" ry="18" fill="%23111" stroke="%23333" stroke-width="3"/><ellipse cx="85" cy="28" rx="25" ry="18" fill="%23111" stroke="%23333" stroke-width="3"/><line x1="60" y1="25" x2="60" y2="25" stroke="%23333" stroke-width="3"/><path d="M60 25 Q60 20 62 25" stroke="%23333" stroke-width="3" fill="none"/><line x1="10" y1="22" x2="2" y2="18" stroke="%23333" stroke-width="3"/><line x1="110" y1="22" x2="118" y2="18" stroke="%23333" stroke-width="3"/></svg>'
        )}`,
      },
      {
        id: "nerdglasses",
        label: "Nerd Glasses",
        svgDataUri: `data:image/svg+xml,${encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 50"><circle cx="35" cy="25" r="20" fill="none" stroke="%23222" stroke-width="4"/><circle cx="85" cy="25" r="20" fill="none" stroke="%23222" stroke-width="4"/><line x1="55" y1="25" x2="65" y2="25" stroke="%23222" stroke-width="4"/><line x1="15" y1="20" x2="2" y2="16" stroke="%23222" stroke-width="3"/><line x1="105" y1="20" x2="118" y2="16" stroke="%23222" stroke-width="3"/></svg>'
        )}`,
      },
    ],
  },
  {
    name: "Speech",
    items: [
      {
        id: "bubble_gm",
        label: "GM!",
        svgDataUri: `data:image/svg+xml,${encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80"><rect x="5" y="5" width="110" height="50" rx="20" fill="white" stroke="%23ccc" stroke-width="2"/><polygon points="25,55 35,75 45,55" fill="white" stroke="%23ccc" stroke-width="2"/><line x1="25" y1="55" x2="45" y2="55" stroke="white" stroke-width="3"/><text x="60" y="37" text-anchor="middle" font-size="22" font-weight="bold" fill="%23333">GM!</text></svg>'
        )}`,
      },
      {
        id: "bubble_wagmi",
        label: "WAGMI",
        svgDataUri: `data:image/svg+xml,${encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 80"><rect x="5" y="5" width="130" height="50" rx="20" fill="white" stroke="%23ccc" stroke-width="2"/><polygon points="90,55 100,75 110,55" fill="white" stroke="%23ccc" stroke-width="2"/><line x1="90" y1="55" x2="110" y2="55" stroke="white" stroke-width="3"/><text x="70" y="37" text-anchor="middle" font-size="18" font-weight="bold" fill="%23333">WAGMI</text></svg>'
        )}`,
      },
      {
        id: "bubble_hodl",
        label: "HODL",
        svgDataUri: `data:image/svg+xml,${encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 130 80"><rect x="5" y="5" width="120" height="50" rx="20" fill="%23f5c518" stroke="%23c4a020" stroke-width="2"/><polygon points="30,55 40,75 50,55" fill="%23f5c518" stroke="%23c4a020" stroke-width="2"/><line x1="30" y1="55" x2="50" y2="55" stroke="%23f5c518" stroke-width="3"/><text x="65" y="37" text-anchor="middle" font-size="20" font-weight="bold" fill="%23333">HODL</text></svg>'
        )}`,
      },
    ],
  },
];

interface PendingAccessory {
  categoryIndex: number;
  itemIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}

export function AccessoriesTool() {
  const {
    currentCanvasDataUrl,
    setCurrentCanvasDataUrl,
    pushHistory,
    addEditOperation,
  } = useNftEditorStore();

  const [pending, setPending] = useState<PendingAccessory | null>(null);

  const selectAccessory = useCallback(
    (categoryIndex: number, itemIndex: number) => {
      setPending({
        categoryIndex,
        itemIndex,
        x: 10,
        y: 10,
        width: 100,
        height: 80,
        rotation: 0,
      });
    },
    []
  );

  const handleApply = useCallback(async () => {
    if (!currentCanvasDataUrl || !pending) return;

    const category = ACCESSORY_CATEGORIES[pending.categoryIndex];
    const item = category.items[pending.itemIndex];

    try {
      const [baseImg, accessoryImg] = await Promise.all([
        loadImage(currentCanvasDataUrl),
        loadImage(item.svgDataUri),
      ]);

      const sourceCanvas = imageToCanvas(baseImg);

      const placement: AccessoryPlacement = {
        accessoryImage: accessoryImg,
        x: pending.x,
        y: pending.y,
        width: pending.width,
        height: pending.height,
        rotation: pending.rotation,
      };

      const result = overlayAccessory(sourceCanvas, placement);
      const newDataUrl = canvasToBase64(result);

      setCurrentCanvasDataUrl(newDataUrl);
      setPending(null);

      pushHistory({
        canvasDataUrl: newDataUrl,
        operation: {
          type: "accessory",
          params: {
            accessoryId: item.id,
            x: pending.x,
            y: pending.y,
            width: pending.width,
            height: pending.height,
            rotation: pending.rotation,
          },
          timestamp: Date.now(),
        },
      });

      addEditOperation({
        type: "accessory",
        params: { accessoryId: item.id },
        timestamp: Date.now(),
      });

      toast.success(`${item.label} added`);
    } catch (error) {
      console.error("Accessory error:", error);
      toast.error("Failed to add accessory");
    }
  }, [
    currentCanvasDataUrl,
    pending,
    setCurrentCanvasDataUrl,
    pushHistory,
    addEditOperation,
  ]);

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-medium">Accessories</h3>
        <Badge variant="secondary" className="text-xs">
          Premium
        </Badge>
      </div>
      <p className="text-xs text-muted-foreground">
        Add hats, glasses, or speech bubbles to your NFT.
      </p>

      {/* Accessory categories */}
      {ACCESSORY_CATEGORIES.map((category, catIdx) => (
        <div key={category.name} className="flex flex-col gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            {category.name}
          </span>
          <div className="flex gap-2">
            {category.items.map((item, itemIdx) => (
              <button
                key={item.id}
                className={`flex flex-col items-center gap-1 rounded-lg border p-2 transition-colors ${
                  pending?.categoryIndex === catIdx &&
                  pending?.itemIndex === itemIdx
                    ? "border-primary bg-primary/10"
                    : "border-border hover:border-muted-foreground"
                }`}
                onClick={() => selectAccessory(catIdx, itemIdx)}
              >
                <img
                  src={item.svgDataUri}
                  alt={item.label}
                  className="h-10 w-14 object-contain"
                />
                <span className="text-[10px]">{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      ))}

      {/* Placement controls (shown when an accessory is selected) */}
      {pending && (
        <div className="flex flex-col gap-3 border-t border-border pt-3">
          <span className="text-xs font-medium">Position & Size</span>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">X Position</span>
              <span className="text-xs font-mono">{pending.x}px</span>
            </div>
            <Slider
              min={0}
              max={500}
              step={5}
              value={[pending.x]}
              onValueChange={([v]) => setPending({ ...pending, x: v })}
            />
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Y Position</span>
              <span className="text-xs font-mono">{pending.y}px</span>
            </div>
            <Slider
              min={0}
              max={500}
              step={5}
              value={[pending.y]}
              onValueChange={([v]) => setPending({ ...pending, y: v })}
            />
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Width</span>
              <span className="text-xs font-mono">{pending.width}px</span>
            </div>
            <Slider
              min={20}
              max={500}
              step={5}
              value={[pending.width]}
              onValueChange={([v]) => setPending({ ...pending, width: v })}
            />
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Height</span>
              <span className="text-xs font-mono">{pending.height}px</span>
            </div>
            <Slider
              min={20}
              max={500}
              step={5}
              value={[pending.height]}
              onValueChange={([v]) => setPending({ ...pending, height: v })}
            />
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Rotation</span>
              <span className="text-xs font-mono">{pending.rotation}deg</span>
            </div>
            <Slider
              min={-180}
              max={180}
              step={5}
              value={[pending.rotation]}
              onValueChange={([v]) => setPending({ ...pending, rotation: v })}
            />
          </div>

          <div className="flex gap-2">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => setPending(null)}
            >
              Cancel
            </Button>
            <Button
              className="flex-1"
              onClick={handleApply}
              disabled={!currentCanvasDataUrl}
            >
              Place Accessory
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Create the brightness/contrast/saturation tool**

Create `src/components/editor/tools/brightness-tool.tsx`:
```tsx
"use client";

import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { useNftEditorStore } from "@/hooks/use-nft-editor";
import {
  loadImage,
  imageToCanvas,
  applyAdjustments,
  canvasToBase64,
} from "@/lib/editor/canvas-operations";
import { toast } from "sonner";

export function BrightnessTool() {
  const {
    currentCanvasDataUrl,
    setCurrentCanvasDataUrl,
    adjustments,
    setAdjustments,
    pushHistory,
    addEditOperation,
  } = useNftEditorStore();

  const isModified =
    adjustments.brightness !== 0 ||
    adjustments.contrast !== 0 ||
    adjustments.saturation !== 0;

  const handleApply = useCallback(async () => {
    if (!currentCanvasDataUrl || !isModified) return;

    try {
      const img = await loadImage(currentCanvasDataUrl);
      const sourceCanvas = imageToCanvas(img);
      const adjusted = applyAdjustments(sourceCanvas, adjustments);
      const newDataUrl = canvasToBase64(adjusted);

      setCurrentCanvasDataUrl(newDataUrl);
      setAdjustments({ brightness: 0, contrast: 0, saturation: 0 });

      pushHistory({
        canvasDataUrl: newDataUrl,
        operation: {
          type: "brightness",
          params: { ...adjustments },
          timestamp: Date.now(),
        },
      });

      addEditOperation({
        type: "brightness",
        params: { ...adjustments },
        timestamp: Date.now(),
      });

      toast.success("Adjustments applied");
    } catch (error) {
      console.error("Brightness error:", error);
      toast.error("Failed to apply adjustments");
    }
  }, [
    currentCanvasDataUrl,
    adjustments,
    isModified,
    setCurrentCanvasDataUrl,
    setAdjustments,
    pushHistory,
    addEditOperation,
  ]);

  const handleReset = useCallback(() => {
    setAdjustments({ brightness: 0, contrast: 0, saturation: 0 });
  }, [setAdjustments]);

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-medium">Brightness / Contrast / Saturation</h3>
        <Badge variant="secondary" className="text-xs">
          Premium
        </Badge>
      </div>
      <p className="text-xs text-muted-foreground">
        Fine-tune the image appearance with manual sliders.
      </p>

      {/* Brightness */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">Brightness</span>
          <span className="text-xs font-mono">{adjustments.brightness}</span>
        </div>
        <Slider
          min={-100}
          max={100}
          step={1}
          value={[adjustments.brightness]}
          onValueChange={([v]) => setAdjustments({ brightness: v })}
        />
      </div>

      {/* Contrast */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">Contrast</span>
          <span className="text-xs font-mono">{adjustments.contrast}</span>
        </div>
        <Slider
          min={-100}
          max={100}
          step={1}
          value={[adjustments.contrast]}
          onValueChange={([v]) => setAdjustments({ contrast: v })}
        />
      </div>

      {/* Saturation */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">Saturation</span>
          <span className="text-xs font-mono">{adjustments.saturation}</span>
        </div>
        <Slider
          min={-100}
          max={100}
          step={1}
          value={[adjustments.saturation]}
          onValueChange={([v]) => setAdjustments({ saturation: v })}
        />
      </div>

      {/* Action buttons */}
      <div className="flex gap-2">
        <Button
          variant="outline"
          className="flex-1"
          onClick={handleReset}
          disabled={!isModified}
        >
          Reset
        </Button>
        <Button
          className="flex-1"
          onClick={handleApply}
          disabled={!isModified || !currentCanvasDataUrl}
        >
          Apply
        </Button>
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Create the erase brush tool**

Create `src/components/editor/tools/erase-tool.tsx`:
```tsx
"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useNftEditorStore } from "@/hooks/use-nft-editor";

export function EraseTool() {
  const {
    eraseBrushActive,
    setEraseBrushActive,
    eraseBrushSize,
    setEraseBrushSize,
  } = useNftEditorStore();

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-medium">Erase Brush</h3>
        <Badge variant="secondary" className="text-xs">
          Premium
        </Badge>
      </div>
      <p className="text-xs text-muted-foreground">
        Manually erase parts of the image by drawing over them. Erased areas
        become transparent.
      </p>

      {/* Activate brush */}
      <Button
        variant={eraseBrushActive ? "default" : "outline"}
        onClick={() => setEraseBrushActive(!eraseBrushActive)}
        className="w-full"
      >
        {eraseBrushActive ? "Brush Active - Draw to Erase" : "Enable Erase Brush"}
      </Button>

      {eraseBrushActive && (
        <>
          {/* Brush size slider */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Brush Size</span>
              <span className="text-xs font-mono">{eraseBrushSize}px</span>
            </div>
            <Slider
              min={5}
              max={100}
              step={1}
              value={[eraseBrushSize]}
              onValueChange={([v]) => setEraseBrushSize(v)}
            />
          </div>

          {/* Size presets */}
          <div className="flex gap-2">
            {[10, 20, 40, 60, 80].map((size) => (
              <Button
                key={size}
                variant={eraseBrushSize === size ? "default" : "outline"}
                size="sm"
                className="flex-1 text-xs"
                onClick={() => setEraseBrushSize(size)}
              >
                {size}px
              </Button>
            ))}
          </div>

          {/* Brush preview */}
          <div className="flex items-center justify-center rounded-lg bg-neutral-800 p-4">
            <div
              className="rounded-full border border-dashed border-white/50"
              style={{
                width: `${Math.min(eraseBrushSize, 80)}px`,
                height: `${Math.min(eraseBrushSize, 80)}px`,
              }}
            />
          </div>

          <p className="text-xs text-muted-foreground">
            Tip: Use a smaller brush for precise edges and a larger brush for
            broad strokes. Each stroke is recorded in history for undo.
          </p>
        </>
      )}
    </div>
  );
}
```

- [ ] **Step 6: Verify all premium tool components compile**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 7: Commit**

```bash
git add src/components/editor/tools/filters-tool.tsx src/components/editor/tools/crop-shape-tool.tsx src/components/editor/tools/accessories-tool.tsx src/components/editor/tools/brightness-tool.tsx src/components/editor/tools/erase-tool.tsx
git commit -m "feat(editor): add premium tool components (filters, crop, accessories, brightness, erase)"
```

---

### Task 7: Editor Toolbar Component

**Files:**
- Create: `src/components/editor/editor-toolbar.tsx`

- [ ] **Step 1: Create the toolbar component**

Create `src/components/editor/editor-toolbar.tsx`:
```tsx
"use client";

import { useRef } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useNftEditorStore, type EditorTool } from "@/hooks/use-nft-editor";

interface ToolDefinition {
  id: EditorTool;
  label: string;
  icon: React.ReactNode;
  premium: boolean;
}

const TOOLS: ToolDefinition[] = [
  {
    id: "background-removal",
    label: "BG Remove",
    premium: false,
    icon: <WandIcon />,
  },
  {
    id: "resize",
    label: "Resize",
    premium: false,
    icon: <MaximizeIcon />,
  },
  {
    id: "rotate",
    label: "Rotate",
    premium: false,
    icon: <RotateIcon />,
  },
  {
    id: "flip",
    label: "Flip",
    premium: false,
    icon: <FlipIcon />,
  },
  {
    id: "opacity",
    label: "Opacity",
    premium: false,
    icon: <OpacityIcon />,
  },
  {
    id: "border",
    label: "Border",
    premium: false,
    icon: <BorderIcon />,
  },
  {
    id: "filters",
    label: "Filters",
    premium: true,
    icon: <PaletteIcon />,
  },
  {
    id: "crop-shape",
    label: "Crop",
    premium: true,
    icon: <CropIcon />,
  },
  {
    id: "accessories",
    label: "Stickers",
    premium: true,
    icon: <StickerIcon />,
  },
  {
    id: "brightness",
    label: "Adjust",
    premium: true,
    icon: <SunIcon />,
  },
  {
    id: "erase",
    label: "Erase",
    premium: true,
    icon: <EraserIcon />,
  },
];

interface EditorToolbarProps {
  isPremium: boolean;
  onPremiumPrompt: () => void;
  className?: string;
}

export function EditorToolbar({
  isPremium,
  onPremiumPrompt,
  className,
}: EditorToolbarProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { activeTool, setActiveTool } = useNftEditorStore();

  const handleToolClick = (tool: ToolDefinition) => {
    if (tool.premium && !isPremium) {
      onPremiumPrompt();
      return;
    }

    // Toggle tool - clicking the active tool deselects it
    setActiveTool(activeTool === tool.id ? null : tool.id);
  };

  return (
    <div className={cn("border-t border-border bg-background", className)}>
      <div
        ref={scrollRef}
        className="flex gap-1 overflow-x-auto px-2 py-2 scrollbar-none"
        style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
      >
        {TOOLS.map((tool) => {
          const isActive = activeTool === tool.id;
          const isLocked = tool.premium && !isPremium;

          return (
            <button
              key={tool.id}
              onClick={() => handleToolClick(tool)}
              className={cn(
                "relative flex min-w-[60px] flex-col items-center gap-1 rounded-lg px-2 py-2 text-xs transition-colors",
                isActive
                  ? "bg-primary text-primary-foreground"
                  : isLocked
                    ? "text-muted-foreground/50"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
              )}
            >
              <div className="relative">
                <div className="h-5 w-5">{tool.icon}</div>
                {isLocked && (
                  <div className="absolute -right-1.5 -top-1.5">
                    <LockIcon />
                  </div>
                )}
              </div>
              <span className="whitespace-nowrap">{tool.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── Inline SVG Icons ────────────────────────────────────────

function WandIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-full w-full">
      <path d="m15 4-1 1 4 4 1-1a2.83 2.83 0 1 0-4-4Z" />
      <path d="m14 5-9 9v4h4l9-9" />
    </svg>
  );
}

function MaximizeIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-full w-full">
      <path d="M15 3h6v6" />
      <path d="M9 21H3v-6" />
      <path d="m21 3-7 7" />
      <path d="m3 21 7-7" />
    </svg>
  );
}

function RotateIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-full w-full">
      <path d="M21 12a9 9 0 1 1-9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
    </svg>
  );
}

function FlipIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-full w-full">
      <path d="M8 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h3" />
      <path d="M16 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3" />
      <path d="M12 20v2" />
      <path d="M12 14v2" />
      <path d="M12 8v2" />
      <path d="M12 2v2" />
    </svg>
  );
}

function OpacityIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-full w-full">
      <circle cx="12" cy="12" r="10" />
      <path d="M12 2a10 10 0 0 1 0 20" fill="currentColor" opacity="0.3" />
    </svg>
  );
}

function BorderIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-full w-full">
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <rect x="6" y="6" width="12" height="12" rx="1" strokeDasharray="3 3" />
    </svg>
  );
}

function PaletteIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-full w-full">
      <circle cx="13.5" cy="6.5" r="0.5" fill="currentColor" />
      <circle cx="17.5" cy="10.5" r="0.5" fill="currentColor" />
      <circle cx="8.5" cy="7.5" r="0.5" fill="currentColor" />
      <circle cx="6.5" cy="12.5" r="0.5" fill="currentColor" />
      <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
    </svg>
  );
}

function CropIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-full w-full">
      <path d="M6 2v14a2 2 0 0 0 2 2h14" />
      <path d="M18 22V8a2 2 0 0 0-2-2H2" />
    </svg>
  );
}

function StickerIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-full w-full">
      <path d="M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z" />
      <path d="M14 3v4a2 2 0 0 0 2 2h4" />
      <path d="M8 13h0" />
      <path d="M16 13h0" />
      <path d="M10 16s0.8 1 2 1c1.2 0 2-1 2-1" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-full w-full">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2" /><path d="M12 20v2" />
      <path d="m4.93 4.93 1.41 1.41" /><path d="m17.66 17.66 1.41 1.41" />
      <path d="M2 12h2" /><path d="M20 12h2" />
      <path d="m6.34 17.66-1.41 1.41" /><path d="m19.07 4.93-1.41 1.41" />
    </svg>
  );
}

function EraserIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-full w-full">
      <path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21" />
      <path d="M22 21H7" />
      <path d="m5 11 9 9" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="h-3 w-3 text-amber-500">
      <path d="M8 1a3.5 3.5 0 0 0-3.5 3.5V6H3.5A1.5 1.5 0 0 0 2 7.5v6A1.5 1.5 0 0 0 3.5 15h9a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 12.5 6h-1V4.5A3.5 3.5 0 0 0 8 1zm2 5H6V4.5a2 2 0 1 1 4 0V6z" />
    </svg>
  );
}
```

- [ ] **Step 2: Add shadcn/ui Slider component (if not already added)**

Run:
```bash
npx shadcn@latest add slider
```

Expected: `src/components/ui/slider.tsx` created (or already exists from Plan 1).

- [ ] **Step 3: Verify the toolbar compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 4: Commit**

```bash
git add src/components/editor/editor-toolbar.tsx
git commit -m "feat(editor): add scrollable editor toolbar with free/premium tool icons"
```

---

### Task 8: Main NFT Editor Component

**Files:**
- Create: `src/components/editor/nft-editor.tsx`

- [ ] **Step 1: Create the main editor orchestrator component**

Create `src/components/editor/nft-editor.tsx`:
```tsx
"use client";

import { useEffect, useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import type { NftItem } from "@/types";
import { useNftEditorStore } from "@/hooks/use-nft-editor";
import { EditorCanvas } from "./editor-canvas";
import { EditorToolbar } from "./editor-toolbar";
import { BackgroundRemovalTool } from "./tools/background-removal";
import { ResizeTool } from "./tools/resize-tool";
import { RotateTool } from "./tools/rotate-tool";
import { FlipTool } from "./tools/flip-tool";
import { OpacityTool } from "./tools/opacity-tool";
import { BorderTool } from "./tools/border-tool";
import { FiltersTool } from "./tools/filters-tool";
import { CropShapeTool } from "./tools/crop-shape-tool";
import { AccessoriesTool } from "./tools/accessories-tool";
import { BrightnessTool } from "./tools/brightness-tool";
import { EraseTool } from "./tools/erase-tool";
import {
  savePreparedNft,
  getPreparedNft,
} from "@/lib/editor/indexeddb";
import { loadImage, imageToCanvas, canvasToBase64 } from "@/lib/editor/canvas-operations";

interface NftEditorProps {
  nft: NftItem;
  isPremium: boolean;
}

export function NftEditor({ nft, isPremium }: NftEditorProps) {
  const router = useRouter();
  const [premiumDialogOpen, setPremiumDialogOpen] = useState(false);
  const [loadingExisting, setLoadingExisting] = useState(true);

  const {
    setNft,
    setOriginalImageUrl,
    setCurrentCanvasDataUrl,
    currentCanvasDataUrl,
    activeTool,
    setActiveTool,
    isSaving,
    setIsSaving,
    editOperations,
    pushHistory,
    addEditOperation,
    resetEditor,
    undo,
    redo,
    canUndo,
    canRedo,
    setBgRemoved,
  } = useNftEditorStore();

  // ─── Initialize editor with NFT image ──────────────────────

  useEffect(() => {
    const initEditor = async () => {
      resetEditor();
      setNft(nft);

      // Check if a prepared version exists
      const existing = await getPreparedNft(nft.id);
      if (existing) {
        // Load the previously prepared version
        setOriginalImageUrl(nft.imageUrl);
        setCurrentCanvasDataUrl(existing.preparedImageBase64);
        setLoadingExisting(false);
        return;
      }

      // Load original image
      try {
        const img = await loadImage(nft.imageUrl);
        const canvas = imageToCanvas(img);
        const dataUrl = canvasToBase64(canvas);

        setOriginalImageUrl(dataUrl);
        setCurrentCanvasDataUrl(dataUrl);

        // Auto background removal on first open
        triggerAutoBackgroundRemoval(dataUrl);
      } catch (error) {
        console.error("Failed to load NFT image:", error);
        toast.error("Failed to load image. Please try again.");
      }

      setLoadingExisting(false);
    };

    initEditor();

    return () => {
      resetEditor();
    };
    // Only run on mount and when nft.id changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nft.id]);

  // ─── Auto background removal on open ───────────────────────

  const triggerAutoBackgroundRemoval = useCallback(
    async (dataUrl: string) => {
      const store = useNftEditorStore.getState();
      store.setBgRemovalLoading(true);

      try {
        const response = await fetch("/api/background-removal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image: dataUrl }),
        });

        if (!response.ok) {
          console.warn("Auto background removal failed, continuing without it");
          store.setBgRemovalLoading(false);
          return;
        }

        const data = await response.json();
        const resultDataUrl = data.image as string;

        store.setCurrentCanvasDataUrl(resultDataUrl);
        store.setBgRemoved(true);

        store.pushHistory({
          canvasDataUrl: resultDataUrl,
          operation: {
            type: "background-removal",
            params: { method: "auto", automatic: true },
            timestamp: Date.now(),
          },
        });

        store.addEditOperation({
          type: "background-removal",
          params: { method: "auto", automatic: true },
          timestamp: Date.now(),
        });

        toast.success("Background auto-removed");
      } catch (error) {
        console.warn("Auto background removal unavailable:", error);
      } finally {
        store.setBgRemovalLoading(false);
      }
    },
    []
  );

  // ─── Save prepared NFT ─────────────────────────────────────

  const handleSave = useCallback(async () => {
    if (!currentCanvasDataUrl || !nft) return;

    setIsSaving(true);
    try {
      await savePreparedNft(nft.id, {
        originalImageUrl: nft.imageUrl,
        preparedImageBase64: currentCanvasDataUrl,
        editOperations: editOperations,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });

      toast.success("Prepared NFT saved successfully");
    } catch (error) {
      console.error("Failed to save prepared NFT:", error);
      toast.error("Failed to save. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }, [currentCanvasDataUrl, nft, editOperations, setIsSaving]);

  // ─── Render active tool panel ──────────────────────────────

  const renderToolPanel = () => {
    switch (activeTool) {
      case "background-removal":
        return <BackgroundRemovalTool />;
      case "resize":
        return <ResizeTool />;
      case "rotate":
        return <RotateTool />;
      case "flip":
        return <FlipTool />;
      case "opacity":
        return <OpacityTool />;
      case "border":
        return <BorderTool />;
      case "filters":
        return <FiltersTool />;
      case "crop-shape":
        return <CropShapeTool />;
      case "accessories":
        return <AccessoriesTool />;
      case "brightness":
        return <BrightnessTool />;
      case "erase":
        return <EraseTool />;
      default:
        return null;
    }
  };

  // ─── Loading state ─────────────────────────────────────────

  if (loadingExisting) {
    return (
      <div className="flex h-[calc(100vh-7.5rem)] flex-col items-center justify-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <p className="text-sm text-muted-foreground">Loading editor...</p>
      </div>
    );
  }

  // ─── Render ────────────────────────────────────────────────

  return (
    <div className="flex h-[calc(100vh-7.5rem)] flex-col">
      {/* Top bar: NFT name + actions */}
      <div className="flex items-center justify-between border-b border-border px-4 py-2">
        <div className="flex items-center gap-2 overflow-hidden">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.back()}
          >
            <ChevronLeftIcon className="h-4 w-4" />
          </Button>
          <div className="truncate">
            <p className="truncate text-sm font-medium">{nft.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {nft.collection}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {/* Undo / Redo */}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => undo()}
            disabled={!canUndo()}
            className="h-8 w-8"
          >
            <UndoIcon className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => redo()}
            disabled={!canRedo()}
            className="h-8 w-8"
          >
            <RedoIcon className="h-4 w-4" />
          </Button>

          {/* Save button */}
          <Button
            size="sm"
            onClick={handleSave}
            disabled={isSaving || !currentCanvasDataUrl}
          >
            {isSaving ? "Saving..." : "Save"}
          </Button>
        </div>
      </div>

      {/* Canvas area */}
      <EditorCanvas className="flex-1" />

      {/* Tool panel (collapsible, shown below canvas) */}
      {activeTool && (
        <div className="max-h-[40vh] overflow-y-auto border-t border-border">
          {renderToolPanel()}
        </div>
      )}

      {/* Toolbar */}
      <EditorToolbar
        isPremium={isPremium}
        onPremiumPrompt={() => setPremiumDialogOpen(true)}
      />

      {/* Premium upsell dialog */}
      <Dialog open={premiumDialogOpen} onOpenChange={setPremiumDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Premium Feature</DialogTitle>
            <DialogDescription>
              This editing tool is available with a Premium subscription.
              Unlock advanced filters, shape cropping, accessories,
              brightness controls, and the erase brush.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <Badge>Color Filters</Badge>
              <Badge>Crop to Shape</Badge>
              <Badge>Accessories</Badge>
              <Badge>Brightness/Contrast</Badge>
              <Badge>Erase Brush</Badge>
            </div>
            <Button
              className="w-full"
              onClick={() => {
                setPremiumDialogOpen(false);
                router.push("/premium");
              }}
            >
              Upgrade to Premium
            </Button>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => setPremiumDialogOpen(false)}
            >
              Maybe Later
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Inline Icons ────────────────────────────────────────────

function ChevronLeftIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="m15 18-6-6 6-6" />
    </svg>
  );
}

function UndoIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M3 7v6h6" />
      <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
    </svg>
  );
}

function RedoIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M21 7v6h-6" />
      <path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13" />
    </svg>
  );
}
```

- [ ] **Step 2: Verify the main editor compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/editor/nft-editor.tsx
git commit -m "feat(editor): add main NFT editor component with auto-bg-removal, save, undo/redo"
```

---

### Task 9: Update Editor Page Route

**Files:**
- Modify: `src/app/editor/page.tsx`

- [ ] **Step 1: Update the editor page to mount NftEditor with route params**

Replace `src/app/editor/page.tsx`:
```tsx
"use client";

import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useAppStore } from "@/stores/app-store";
import { NftEditor } from "@/components/editor/nft-editor";
import { Button } from "@/components/ui/button";
import type { NftItem } from "@/types";

export default function EditorPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const nftId = searchParams.get("nftId");
  const nfts = useAppStore((s) => s.nfts);
  const [nft, setNft] = useState<NftItem | null>(null);
  const [isPremium, setIsPremium] = useState(false);

  useEffect(() => {
    if (!nftId) return;

    // Look up the NFT from the store
    const found = nfts.find((n) => n.id === nftId);
    if (found) {
      setNft(found);
    }
  }, [nftId, nfts]);

  // Check premium status (in a real app this would come from auth session)
  useEffect(() => {
    // TODO: Replace with actual premium check from auth/session
    // For now, default to false (free tier)
    setIsPremium(false);
  }, []);

  // No NFT ID provided
  if (!nftId) {
    return (
      <div className="flex min-h-[calc(100vh-7.5rem)] flex-col items-center justify-center gap-4 p-4">
        <div className="rounded-2xl border border-dashed border-border p-12 text-center">
          <p className="text-lg font-medium">No NFT Selected</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Select an NFT from your collection to edit it.
          </p>
          <Button
            className="mt-4"
            onClick={() => router.push("/collection")}
          >
            Go to Collection
          </Button>
        </div>
      </div>
    );
  }

  // NFT not found in store
  if (!nft) {
    return (
      <div className="flex min-h-[calc(100vh-7.5rem)] flex-col items-center justify-center gap-4 p-4">
        <div className="rounded-2xl border border-dashed border-border p-12 text-center">
          <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-lg font-medium">Loading NFT...</p>
          <p className="mt-1 text-sm text-muted-foreground">
            If this takes too long, the NFT may not be in your collection yet.
          </p>
          <Button
            variant="outline"
            className="mt-4"
            onClick={() => router.push("/collection")}
          >
            Back to Collection
          </Button>
        </div>
      </div>
    );
  }

  return <NftEditor nft={nft} isPremium={isPremium} />;
}
```

- [ ] **Step 2: Verify the page compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/app/editor/page.tsx
git commit -m "feat(editor): update editor page to route NFT by query param to NftEditor"
```

---

### Task 10: Update Collection Page with Prepared Badge

**Files:**
- Modify: `src/app/collection/page.tsx`

- [ ] **Step 1: Update collection page to show prepared badges on NFTs**

Replace `src/app/collection/page.tsx`:
```tsx
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAppStore } from "@/stores/app-store";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getPreparedNftIds } from "@/lib/editor/indexeddb";
import type { NftItem } from "@/types";

export default function CollectionPage() {
  const router = useRouter();
  const nfts = useAppStore((s) => s.nfts);
  const nftsLoading = useAppStore((s) => s.nftsLoading);
  const [preparedIds, setPreparedIds] = useState<Set<string>>(new Set());

  // Load prepared NFT ids from IndexedDB
  useEffect(() => {
    const loadPreparedIds = async () => {
      try {
        const ids = await getPreparedNftIds();
        setPreparedIds(new Set(ids));
      } catch (error) {
        console.error("Failed to load prepared NFT ids:", error);
      }
    };

    loadPreparedIds();
  }, []);

  const handleEditNft = (nft: NftItem) => {
    router.push(`/editor?nftId=${encodeURIComponent(nft.id)}`);
  };

  // Empty state
  if (!nftsLoading && nfts.length === 0) {
    return (
      <div className="flex min-h-[calc(100vh-7.5rem)] flex-col items-center justify-center p-4">
        <div className="rounded-2xl border border-dashed border-border p-12 text-center">
          <p className="text-lg font-medium">No NFTs Found</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Connect a wallet or paste an address to load your NFT collection.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold">NFT Collection</h1>
        <span className="text-sm text-muted-foreground">
          {nfts.length} NFTs
        </span>
      </div>

      {nftsLoading && (
        <div className="flex items-center gap-2 rounded-lg bg-card p-3">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <span className="text-sm text-muted-foreground">
            Loading NFTs...
          </span>
        </div>
      )}

      {/* NFT grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {nfts.map((nft) => {
          const isPrepared = preparedIds.has(nft.id);

          return (
            <div
              key={nft.id}
              className="group relative overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-muted-foreground"
            >
              {/* NFT image */}
              <div className="relative aspect-square overflow-hidden">
                <img
                  src={nft.preparedImageUrl || nft.imageUrl}
                  alt={nft.name}
                  className="h-full w-full object-cover transition-transform group-hover:scale-105"
                  loading="lazy"
                />

                {/* Prepared badge */}
                {isPrepared && (
                  <div className="absolute left-2 top-2">
                    <Badge
                      variant="secondary"
                      className="bg-green-600/90 text-white text-[10px] px-1.5 py-0.5"
                    >
                      <CheckIcon className="mr-0.5 h-3 w-3" />
                      Prepared
                    </Badge>
                  </div>
                )}

                {/* Chain badge */}
                <div className="absolute right-2 top-2">
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0.5">
                    {nft.chain}
                  </Badge>
                </div>
              </div>

              {/* NFT info */}
              <div className="p-2">
                <p className="truncate text-xs font-medium">{nft.name}</p>
                <p className="truncate text-[10px] text-muted-foreground">
                  {nft.collection}
                </p>
              </div>

              {/* Hover overlay with edit button */}
              <div className="absolute inset-0 flex items-center justify-center bg-black/60 opacity-0 transition-opacity group-hover:opacity-100">
                <Button
                  size="sm"
                  onClick={() => handleEditNft(nft)}
                >
                  <EditIcon className="mr-1.5 h-4 w-4" />
                  Edit
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function EditIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
      <path d="m15 5 4 4" />
    </svg>
  );
}
```

- [ ] **Step 2: Verify the collection page compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/app/collection/page.tsx
git commit -m "feat(editor): update collection page with prepared NFT badge and edit button"
```

---

### Task 11: Add PreparedImageUrl Sync to App Store

**Files:**
- Modify: `src/stores/app-store.ts`
- Modify: `src/types/index.ts`

This task ensures that when a prepared NFT is saved in IndexedDB, the app store's `nfts` array gets updated with the `preparedImageUrl`, so other parts of the app (e.g. the face-to-NFT assignment UI) use the prepared version.

- [ ] **Step 1: Add a `PreparedNftMeta` type and a store action to sync prepared images**

Add to `src/types/index.ts` (append at end of file):
```ts
export interface PreparedNftMeta {
  nftId: string;
  preparedImageBase64: string;
}
```

- [ ] **Step 2: Add `syncPreparedNfts` action to the app store**

Update `src/stores/app-store.ts` -- add a new action to the `AppState` interface and its implementation.

Add to the interface:
```ts
  // Sync prepared images from IndexedDB into the nfts array
  syncPreparedNft: (nftId: string, preparedImageUrl: string) => void;
```

Add to the store creation:
```ts
  syncPreparedNft: (nftId, preparedImageUrl) =>
    set((s) => ({
      nfts: s.nfts.map((nft) =>
        nft.id === nftId ? { ...nft, preparedImageUrl } : nft
      ),
    })),
```

- [ ] **Step 3: Update the NftEditor save handler to sync to the app store**

In `src/components/editor/nft-editor.tsx`, update the `handleSave` callback to also call `syncPreparedNft` after saving to IndexedDB.

Add this import at the top:
```ts
import { useAppStore } from "@/stores/app-store";
```

Inside the `NftEditor` component, add:
```ts
const syncPreparedNft = useAppStore((s) => s.syncPreparedNft);
```

Update `handleSave` to include the sync call after the `savePreparedNft` call:
```ts
  const handleSave = useCallback(async () => {
    if (!currentCanvasDataUrl || !nft) return;

    setIsSaving(true);
    try {
      await savePreparedNft(nft.id, {
        originalImageUrl: nft.imageUrl,
        preparedImageBase64: currentCanvasDataUrl,
        editOperations: editOperations,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });

      // Sync the prepared image URL into the global app store
      syncPreparedNft(nft.id, currentCanvasDataUrl);

      toast.success("Prepared NFT saved successfully");
    } catch (error) {
      console.error("Failed to save prepared NFT:", error);
      toast.error("Failed to save. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }, [currentCanvasDataUrl, nft, editOperations, setIsSaving, syncPreparedNft]);
```

- [ ] **Step 4: Verify everything compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 5: Commit**

```bash
git add src/types/index.ts src/stores/app-store.ts src/components/editor/nft-editor.tsx
git commit -m "feat(editor): sync prepared NFT images from IndexedDB to global app store"
```

---

### Task 12: Verify Full Build and Integration

**Files:** None (verification only)

- [ ] **Step 1: Run type check**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors across all new files.

- [ ] **Step 2: Run linter**

Run:
```bash
npm run lint
```

Expected: No lint errors (or only pre-existing warnings).

- [ ] **Step 3: Run production build**

Run:
```bash
npm run build
```

Expected: Build succeeds. Editor page, collection page, and all components compile correctly.

- [ ] **Step 4: Manual smoke test**

Run:
```bash
npm run dev
```

Verify:
1. Navigate to `/editor` -- should show "No NFT Selected" with a button to go to collection.
2. Navigate to `/editor?nftId=test-id` -- should show loading state, then NFT not found (since no NFTs in store yet).
3. Navigate to `/collection` -- should show empty state.
4. All editor components render without runtime errors when an NFT is provided.
5. The toolbar scrolls horizontally on narrow screens.
6. Premium tools show a lock icon for free-tier users.
7. Clicking a locked tool opens the premium upsell dialog.

- [ ] **Step 5: Fix any issues found**

Address any build errors, type errors, lint issues, or runtime problems. Re-run checks after fixing.

- [ ] **Step 6: Final commit**

```bash
git add -A
git commit -m "fix: resolve any build/lint issues from NFT editor implementation"
```

Only commit if there were actual fixes needed. Skip if everything passed clean.
