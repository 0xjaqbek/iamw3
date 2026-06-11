"use client";

import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useNftEditorStore } from "@/hooks/use-nft-editor";
import {
  loadImage,
  imageToCanvas,
  canvasToBase64,
  scaleCanvas,
} from "@/lib/editor/canvas-operations";
import { toast } from "sonner";

const PRESETS = [25, 50, 75, 100, 150, 200];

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

  const scalePercent = Math.round(scale * 100);

  const handleApply = useCallback(async () => {
    if (!currentCanvasDataUrl) return;
    try {
      const img = await loadImage(currentCanvasDataUrl);
      const sourceCanvas = imageToCanvas(img);
      const result = scaleCanvas(sourceCanvas, scale);
      const newDataUrl = canvasToBase64(result);
      setCurrentCanvasDataUrl(newDataUrl);
      setScale(1);
      const op = {
        type: "resize" as const,
        params: { scale },
        timestamp: Date.now(),
      };
      pushHistory({ canvasDataUrl: newDataUrl, operation: op });
      addEditOperation(op);
      toast.success(`Image resized to ${scalePercent}%`);
    } catch (error) {
      console.error("Resize failed", error);
      toast.error("Failed to resize image");
    }
  }, [
    currentCanvasDataUrl,
    scale,
    scalePercent,
    setCurrentCanvasDataUrl,
    setScale,
    pushHistory,
    addEditOperation,
  ]);

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">Resize</h3>
        <p className="text-xs text-muted-foreground">
          Scale the image up or down by percentage.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">Scale</span>
          <span className="text-sm font-semibold">{scalePercent}%</span>
        </div>
        <Slider
          min={10}
          max={500}
          step={1}
          value={[scalePercent]}
          onValueChange={(v) => setScale(v[0] / 100)}
        />
      </div>

      <Button
        variant={maintainAspectRatio ? "default" : "outline"}
        size="sm"
        onClick={() => setMaintainAspectRatio(!maintainAspectRatio)}
        className="w-full"
      >
        {maintainAspectRatio ? "Aspect Ratio Locked" : "Lock Aspect Ratio"}
      </Button>

      <div className="flex flex-col gap-2">
        <span className="text-xs text-muted-foreground font-medium">Quick Presets</span>
        <div className="grid grid-cols-3 gap-1.5">
          {PRESETS.map((preset) => (
            <Button
              key={preset}
              variant={scalePercent === preset ? "default" : "outline"}
              size="sm"
              onClick={() => setScale(preset / 100)}
            >
              {preset}%
            </Button>
          ))}
        </div>
      </div>

      <Button
        variant="default"
        size="default"
        onClick={handleApply}
        disabled={!currentCanvasDataUrl || scale === 1}
        className="w-full"
      >
        Apply Resize
      </Button>
    </div>
  );
}
