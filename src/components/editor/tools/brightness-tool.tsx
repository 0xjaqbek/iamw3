"use client";

import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useNftEditorStore } from "@/hooks/use-nft-editor";
import {
  loadImage,
  imageToCanvas,
  canvasToBase64,
  applyAdjustments,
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

  const handleApply = useCallback(async () => {
    if (!currentCanvasDataUrl) return;
    try {
      const img = await loadImage(currentCanvasDataUrl);
      const sourceCanvas = imageToCanvas(img);
      const result = applyAdjustments(sourceCanvas, adjustments);
      const newDataUrl = canvasToBase64(result);
      setCurrentCanvasDataUrl(newDataUrl);
      const op = {
        type: "brightness" as const,
        params: { ...adjustments },
        timestamp: Date.now(),
      };
      pushHistory({ canvasDataUrl: newDataUrl, operation: op });
      addEditOperation(op);
      toast.success("Adjustments applied");
    } catch (error) {
      console.error("Adjustments failed", error);
      toast.error("Failed to apply adjustments");
    }
  }, [
    currentCanvasDataUrl,
    adjustments,
    setCurrentCanvasDataUrl,
    pushHistory,
    addEditOperation,
  ]);

  const handleReset = useCallback(() => {
    setAdjustments({ brightness: 0, contrast: 0, saturation: 0 });
  }, [setAdjustments]);

  const isDefault =
    adjustments.brightness === 0 &&
    adjustments.contrast === 0 &&
    adjustments.saturation === 0;

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">Adjustments</h3>
        <p className="text-xs text-muted-foreground">
          Fine-tune brightness, contrast, and saturation.
        </p>
      </div>

      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Brightness</span>
            <span className="text-sm font-semibold">
              {adjustments.brightness > 0
                ? `+${adjustments.brightness}`
                : adjustments.brightness}
            </span>
          </div>
          <Slider
            min={-100}
            max={100}
            step={1}
            value={[adjustments.brightness]}
            onValueChange={(v) => setAdjustments({ brightness: v[0] })}
          />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Contrast</span>
            <span className="text-sm font-semibold">
              {adjustments.contrast > 0
                ? `+${adjustments.contrast}`
                : adjustments.contrast}
            </span>
          </div>
          <Slider
            min={-100}
            max={100}
            step={1}
            value={[adjustments.contrast]}
            onValueChange={(v) => setAdjustments({ contrast: v[0] })}
          />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Saturation</span>
            <span className="text-sm font-semibold">
              {adjustments.saturation > 0
                ? `+${adjustments.saturation}`
                : adjustments.saturation}
            </span>
          </div>
          <Slider
            min={-100}
            max={100}
            step={1}
            value={[adjustments.saturation]}
            onValueChange={(v) => setAdjustments({ saturation: v[0] })}
          />
        </div>
      </div>

      <div className="flex gap-2">
        <Button
          variant="outline"
          size="default"
          onClick={handleReset}
          disabled={isDefault}
          className="flex-1"
        >
          Reset
        </Button>
        <Button
          variant="default"
          size="default"
          onClick={handleApply}
          disabled={!currentCanvasDataUrl || isDefault}
          className="flex-1"
        >
          Apply
        </Button>
      </div>
    </div>
  );
}
