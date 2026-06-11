"use client";

import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useNftEditorStore } from "@/hooks/use-nft-editor";
import { toast } from "sonner";

export function BackgroundRemovalTool() {
  const {
    currentCanvasDataUrl,
    setCurrentCanvasDataUrl,
    bgRemovalLoading,
    setBgRemovalLoading,
    bgRemoved,
    setBgRemoved,
    touchUpBrushActive,
    setTouchUpBrushActive,
    touchUpBrushSize,
    setTouchUpBrushSize,
    pushHistory,
    addEditOperation,
  } = useNftEditorStore();

  const handleRemoveBackground = useCallback(async () => {
    if (!currentCanvasDataUrl) {
      toast.error("No image loaded");
      return;
    }
    setBgRemovalLoading(true);
    try {
      const res = await fetch("/api/background-removal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: currentCanvasDataUrl }),
      });
      if (!res.ok) {
        throw new Error(`Server error: ${res.status}`);
      }
      const data: { image: string } = await res.json();
      setCurrentCanvasDataUrl(data.image);
      const op = {
        type: "background-removal" as const,
        params: {},
        timestamp: Date.now(),
      };
      pushHistory({ canvasDataUrl: data.image, operation: op });
      addEditOperation(op);
      setBgRemoved(true);
      toast.success("Background removed");
    } catch (error) {
      console.error("Background removal failed", error);
      toast.error("Background removal failed");
    } finally {
      setBgRemovalLoading(false);
    }
  }, [
    currentCanvasDataUrl,
    setCurrentCanvasDataUrl,
    setBgRemovalLoading,
    setBgRemoved,
    pushHistory,
    addEditOperation,
  ]);

  const handleToggleTouchUp = useCallback(() => {
    setTouchUpBrushActive(!touchUpBrushActive);
  }, [touchUpBrushActive, setTouchUpBrushActive]);

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">Background Removal</h3>
        <p className="text-xs text-muted-foreground">
          Automatically remove the background from your image using AI.
        </p>
      </div>

      <Button
        variant="default"
        size="default"
        onClick={handleRemoveBackground}
        disabled={bgRemovalLoading || !currentCanvasDataUrl}
        className="w-full"
      >
        {bgRemovalLoading ? (
          <span className="flex items-center gap-2">
            <svg
              className="animate-spin size-4"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              />
            </svg>
            Removing background...
          </span>
        ) : (
          "Remove Background"
        )}
      </Button>

      {bgRemoved && (
        <div className="flex flex-col gap-3 border border-border rounded-lg p-3">
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
            Manual Touch-Up
          </h4>
          <p className="text-xs text-muted-foreground">
            Enable the touch-up brush to manually erase remaining background
            pixels.
          </p>

          <Button
            variant={touchUpBrushActive ? "default" : "outline"}
            size="sm"
            onClick={handleToggleTouchUp}
            className="w-full"
          >
            {touchUpBrushActive ? "Brush Active — Click to Disable" : "Enable Touch-Up Brush"}
          </Button>

          {touchUpBrushActive && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Brush Size</span>
                <span className="text-xs font-medium">{touchUpBrushSize}px</span>
              </div>
              <Slider
                min={5}
                max={100}
                step={1}
                value={[touchUpBrushSize]}
                onValueChange={(v) => setTouchUpBrushSize(v[0])}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
