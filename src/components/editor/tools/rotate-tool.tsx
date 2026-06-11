"use client";

import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useNftEditorStore } from "@/hooks/use-nft-editor";
import {
  loadImage,
  imageToCanvas,
  canvasToBase64,
  rotateCanvas,
} from "@/lib/editor/canvas-operations";
import { toast } from "sonner";

const SNAP_ANGLES = [0, 90, 180, 270];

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
    if (!currentCanvasDataUrl) return;
    try {
      const img = await loadImage(currentCanvasDataUrl);
      const sourceCanvas = imageToCanvas(img);
      const result = rotateCanvas(sourceCanvas, rotation);
      const newDataUrl = canvasToBase64(result);
      setCurrentCanvasDataUrl(newDataUrl);
      setRotation(0);
      const op = {
        type: "rotate" as const,
        params: { rotation },
        timestamp: Date.now(),
      };
      pushHistory({ canvasDataUrl: newDataUrl, operation: op });
      addEditOperation(op);
      toast.success(`Image rotated by ${rotation}°`);
    } catch (error) {
      console.error("Rotate failed", error);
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

  const handleQuickRotate = useCallback(
    async (delta: number) => {
      if (!currentCanvasDataUrl) return;
      try {
        const img = await loadImage(currentCanvasDataUrl);
        const sourceCanvas = imageToCanvas(img);
        const result = rotateCanvas(sourceCanvas, delta);
        const newDataUrl = canvasToBase64(result);
        setCurrentCanvasDataUrl(newDataUrl);
        const op = {
          type: "rotate" as const,
          params: { rotation: delta },
          timestamp: Date.now(),
        };
        pushHistory({ canvasDataUrl: newDataUrl, operation: op });
        addEditOperation(op);
        toast.success(`Image rotated by ${delta}°`);
      } catch (error) {
        console.error("Rotate failed", error);
        toast.error("Failed to rotate image");
      }
    },
    [currentCanvasDataUrl, setCurrentCanvasDataUrl, pushHistory, addEditOperation]
  );

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">Rotate</h3>
        <p className="text-xs text-muted-foreground">
          Rotate the image freely or snap to common angles.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">Angle</span>
          <span className="text-sm font-semibold">{rotation}°</span>
        </div>
        <Slider
          min={-180}
          max={180}
          step={1}
          value={[rotation]}
          onValueChange={(v) => setRotation(v[0])}
        />
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-xs text-muted-foreground font-medium">Snap To</span>
        <div className="grid grid-cols-4 gap-1.5">
          {SNAP_ANGLES.map((angle) => (
            <Button
              key={angle}
              variant={rotation === angle ? "default" : "outline"}
              size="sm"
              onClick={() => setRotation(angle)}
            >
              {angle}°
            </Button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-xs text-muted-foreground font-medium">Quick Rotate</span>
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            size="default"
            onClick={() => handleQuickRotate(-90)}
            disabled={!currentCanvasDataUrl}
            className="flex items-center gap-2"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
            </svg>
            -90°
          </Button>
          <Button
            variant="outline"
            size="default"
            onClick={() => handleQuickRotate(90)}
            disabled={!currentCanvasDataUrl}
            className="flex items-center gap-2"
          >
            +90°
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 12a9 9 0 1 1-9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
              <path d="M21 3v5h-5" />
            </svg>
          </Button>
        </div>
      </div>

      <Button
        variant="default"
        size="default"
        onClick={handleApply}
        disabled={!currentCanvasDataUrl || rotation === 0}
        className="w-full"
      >
        Apply Rotation
      </Button>
    </div>
  );
}
