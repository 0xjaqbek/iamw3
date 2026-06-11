/**
 * Canvas manipulation utilities for the NFT editor.
 * All operations work on HTMLCanvasElement.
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

  const padding = thickness;
  const canvas = document.createElement("canvas");
  canvas.width = source.width + padding * 2;
  canvas.height = source.height + padding * 2;
  const ctx = canvas.getContext("2d")!;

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
 * Apply a color filter using pixel manipulation.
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
        data[i] = Math.min(255, data[i] * 1.5);
        data[i + 1] = Math.min(255, data[i + 1] * 0.8);
        data[i + 2] = Math.min(255, data[i + 2] * 1.8);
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
        data[i] = Math.min(255, data[i] + 25);
        data[i + 1] = Math.min(255, data[i + 1] + 10);
        data[i + 2] = Math.max(0, data[i + 2] - 15);
      }
      break;

    case "cool":
      for (let i = 0; i < data.length; i += 4) {
        data[i] = Math.max(0, data[i] - 15);
        data[i + 1] = Math.min(255, data[i + 1] + 5);
        data[i + 2] = Math.min(255, data[i + 2] + 25);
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
    ctx.beginPath();
    ctx.arc(points[0].x, points[0].y, brushRadius, 0, Math.PI * 2);
    ctx.fill();
  } else {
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

  ctx.drawImage(source, 0, 0);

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
