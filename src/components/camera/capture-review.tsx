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
