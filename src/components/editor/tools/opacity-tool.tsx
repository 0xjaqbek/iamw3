"use client";

import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useNftEditorStore } from "@/hooks/use-nft-editor";
import {
  loadImage,
  imageToCanvas,
  canvasToBase64,
  applyOpacity,
} from "@/lib/editor/canvas-operations";
import { toast } from "sonner";

const PRESETS = [25, 50, 75, 100];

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
    if (!currentCanvasDataUrl) return;
    try {
      const img = await loadImage(currentCanvasDataUrl);
      const sourceCanvas = imageToCanvas(img);
      const result = applyOpacity(sourceCanvas, opacity);
      const newDataUrl = canvasToBase64(result);
      setCurrentCanvasDataUrl(newDataUrl);
      setOpacity(100);
      const op = {
        type: "opacity" as const,
        params: { opacity },
        timestamp: Date.now(),
      };
      pushHistory({ canvasDataUrl: newDataUrl, operation: op });
      addEditOperation(op);
      toast.success(`Opacity set to ${opacity}%`);
    } catch (error) {
      console.error("Opacity failed", error);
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
        <h3 className="text-sm font-semibold">Opacity</h3>
        <p className="text-xs text-muted-foreground">
          Adjust the transparency level of the image.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">Opacity</span>
          <span className="text-sm font-semibold">{opacity}%</span>
        </div>
        <Slider
          min={0}
          max={100}
          step={1}
          value={[opacity]}
          onValueChange={(v) => setOpacity(v[0])}
        />
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-xs text-muted-foreground font-medium">Presets</span>
        <div className="grid grid-cols-4 gap-1.5">
          {PRESETS.map((preset) => (
            <Button
              key={preset}
              variant={opacity === preset ? "default" : "outline"}
              size="sm"
              onClick={() => setOpacity(preset)}
            >
              {preset}%
            </Button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3 rounded-lg border border-border p-3">
        <span className="text-xs text-muted-foreground">Preview</span>
        <div
          className="size-10 rounded border border-border overflow-hidden"
          style={{
            backgroundImage:
              "linear-gradient(45deg, #ccc 25%, transparent 25%), linear-gradient(-45deg, #ccc 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #ccc 75%), linear-gradient(-45deg, transparent 75%, #ccc 75%)",
            backgroundSize: "8px 8px",
            backgroundPosition: "0 0, 0 4px, 4px -4px, -4px 0px",
          }}
        >
          <div
            className="w-full h-full bg-primary rounded"
            style={{ opacity: opacity / 100 }}
          />
        </div>
        <span className="text-xs font-medium">{opacity}% opacity</span>
      </div>

      <Button
        variant="default"
        size="default"
        onClick={handleApply}
        disabled={!currentCanvasDataUrl || opacity === 100}
        className="w-full"
      >
        Apply Opacity
      </Button>
    </div>
  );
}
