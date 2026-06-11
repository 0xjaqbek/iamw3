"use client";

import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { useNftEditorStore } from "@/hooks/use-nft-editor";
import {
  loadImage,
  imageToCanvas,
  canvasToBase64,
  cropToShape,
} from "@/lib/editor/canvas-operations";
import type { CropShape } from "@/lib/editor/canvas-operations";
import { toast } from "sonner";

const SHAPES: { label: string; value: CropShape; svg: React.ReactNode }[] = [
  {
    label: "Circle",
    value: "circle",
    svg: (
      <svg viewBox="0 0 24 24" className="size-5">
        <circle cx="12" cy="12" r="10" fill="currentColor" />
      </svg>
    ),
  },
  {
    label: "Oval",
    value: "oval",
    svg: (
      <svg viewBox="0 0 24 24" className="size-5">
        <ellipse cx="12" cy="12" rx="11" ry="7" fill="currentColor" />
      </svg>
    ),
  },
  {
    label: "Diamond",
    value: "diamond",
    svg: (
      <svg viewBox="0 0 24 24" className="size-5">
        <polygon points="12,2 22,12 12,22 2,12" fill="currentColor" />
      </svg>
    ),
  },
  {
    label: "Hexagon",
    value: "hexagon",
    svg: (
      <svg viewBox="0 0 24 24" className="size-5">
        <polygon
          points="12,2 21,7 21,17 12,22 3,17 3,7"
          fill="currentColor"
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
      const result = cropToShape(sourceCanvas, cropShape);
      const newDataUrl = canvasToBase64(result);
      setCurrentCanvasDataUrl(newDataUrl);
      const op = {
        type: "crop-shape" as const,
        params: { shape: cropShape },
        timestamp: Date.now(),
      };
      pushHistory({ canvasDataUrl: newDataUrl, operation: op });
      addEditOperation(op);
      toast.success(`Cropped to ${cropShape} shape`);
    } catch (error) {
      console.error("Crop shape failed", error);
      toast.error("Failed to apply crop shape");
    }
  }, [
    currentCanvasDataUrl,
    cropShape,
    setCurrentCanvasDataUrl,
    pushHistory,
    addEditOperation,
  ]);

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">Crop Shape</h3>
        <p className="text-xs text-muted-foreground">
          Mask your NFT into a geometric shape.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {SHAPES.map(({ label, value, svg }) => (
          <Button
            key={value}
            variant={cropShape === value ? "default" : "outline"}
            size="default"
            onClick={() => setCropShape(value)}
            className="flex flex-col gap-1.5 h-auto py-3"
          >
            {svg}
            <span className="text-xs">{label}</span>
          </Button>
        ))}
      </div>

      <Button
        variant="default"
        size="default"
        onClick={handleApply}
        disabled={!currentCanvasDataUrl || !cropShape}
        className="w-full"
      >
        Apply Shape
      </Button>
    </div>
  );
}
