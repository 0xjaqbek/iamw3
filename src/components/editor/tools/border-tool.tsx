"use client";

import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useNftEditorStore } from "@/hooks/use-nft-editor";
import {
  loadImage,
  imageToCanvas,
  canvasToBase64,
  applyBorder,
} from "@/lib/editor/canvas-operations";
import { toast } from "sonner";

const COLOR_PRESETS = [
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
    if (!currentCanvasDataUrl) return;
    if (borderThickness <= 0) {
      toast.error("Set a border thickness greater than 0");
      return;
    }
    try {
      const img = await loadImage(currentCanvasDataUrl);
      const sourceCanvas = imageToCanvas(img);
      const result = applyBorder(sourceCanvas, {
        color: borderColor,
        thickness: borderThickness,
      });
      const newDataUrl = canvasToBase64(result);
      setCurrentCanvasDataUrl(newDataUrl);
      setBorderThickness(0);
      const op = {
        type: "border" as const,
        params: { borderColor, borderThickness },
        timestamp: Date.now(),
      };
      pushHistory({ canvasDataUrl: newDataUrl, operation: op });
      addEditOperation(op);
      toast.success(`Border applied (${borderThickness}px)`);
    } catch (error) {
      console.error("Border failed", error);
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
        <h3 className="text-sm font-semibold">Border</h3>
        <p className="text-xs text-muted-foreground">
          Add a colored border around the image.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">Thickness</span>
          <span className="text-sm font-semibold">{borderThickness}px</span>
        </div>
        <Slider
          min={0}
          max={50}
          step={1}
          value={[borderThickness]}
          onValueChange={(v) => setBorderThickness(v[0])}
        />
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-xs text-muted-foreground font-medium">Color Presets</span>
        <div className="flex flex-wrap gap-2">
          {COLOR_PRESETS.map((color) => (
            <button
              key={color}
              type="button"
              onClick={() => setBorderColor(color)}
              className="size-7 rounded-full border-2 transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              style={{
                backgroundColor: color,
                borderColor:
                  borderColor === color ? "hsl(var(--foreground))" : "transparent",
                boxShadow:
                  borderColor === color
                    ? "0 0 0 2px hsl(var(--background)), 0 0 0 4px hsl(var(--foreground))"
                    : "inset 0 0 0 1px rgba(0,0,0,0.15)",
              }}
              aria-label={`Select color ${color}`}
            />
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-xs text-muted-foreground font-medium">Custom Color</span>
        <div className="flex items-center gap-3">
          <input
            type="color"
            value={borderColor}
            onChange={(e) => setBorderColor(e.target.value)}
            className="size-9 cursor-pointer rounded border border-border bg-transparent p-0.5"
            aria-label="Custom border color"
          />
          <span className="text-sm font-mono">{borderColor}</span>
        </div>
      </div>

      <div className="flex items-center gap-3 rounded-lg border border-border p-3">
        <span className="text-xs text-muted-foreground">Preview</span>
        <div
          className="size-12 rounded bg-muted"
          style={{
            outline: `${Math.min(borderThickness, 12)}px solid ${borderColor}`,
            outlineOffset: "0px",
          }}
        />
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-medium">{borderThickness}px</span>
          <span className="text-xs font-mono text-muted-foreground">{borderColor}</span>
        </div>
      </div>

      <Button
        variant="default"
        size="default"
        onClick={handleApply}
        disabled={!currentCanvasDataUrl || borderThickness <= 0}
        className="w-full"
      >
        Apply Border
      </Button>
    </div>
  );
}
