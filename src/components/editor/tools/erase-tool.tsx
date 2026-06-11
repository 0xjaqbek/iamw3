"use client";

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
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">Erase</h3>
        <p className="text-xs text-muted-foreground">
          Draw on the image to erase pixels. The erased area becomes
          transparent.
        </p>
      </div>

      <Button
        variant={eraseBrushActive ? "default" : "outline"}
        size="default"
        onClick={() => setEraseBrushActive(!eraseBrushActive)}
        className="w-full"
      >
        {eraseBrushActive ? "Eraser Active" : "Activate Eraser"}
      </Button>

      {eraseBrushActive && (
        <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
          <p className="text-xs text-primary font-medium">
            Click and drag on the canvas to erase pixels.
          </p>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">Brush Size</span>
          <span className="text-sm font-semibold">{eraseBrushSize}px</span>
        </div>
        <Slider
          min={5}
          max={100}
          step={1}
          value={[eraseBrushSize]}
          onValueChange={(v) => setEraseBrushSize(v[0])}
        />
      </div>

      <div className="flex items-center gap-3 rounded-lg border border-border p-3">
        <div
          className="shrink-0 rounded-full border border-border bg-foreground/20"
          style={{
            width: Math.min(eraseBrushSize, 60),
            height: Math.min(eraseBrushSize, 60),
          }}
        />
        <span className="text-xs text-muted-foreground">
          Brush preview ({eraseBrushSize}px)
        </span>
      </div>
    </div>
  );
}
