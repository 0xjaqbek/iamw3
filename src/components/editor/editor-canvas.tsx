"use client";

import { useRef, useEffect, useCallback, useState } from "react";
import { useNftEditorStore } from "@/hooks/use-nft-editor";
import {
  loadImage,
  imageToCanvas,
  canvasToBase64,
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
    activeTool,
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
      const workCanvas = imageToCanvas(img);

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
      const img = await loadImage(currentCanvasDataUrl);
      const workCanvas = imageToCanvas(img);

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
