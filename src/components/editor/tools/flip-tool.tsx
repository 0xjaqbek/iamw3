"use client";

import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { useNftEditorStore } from "@/hooks/use-nft-editor";
import {
  loadImage,
  imageToCanvas,
  canvasToBase64,
  flipCanvas,
} from "@/lib/editor/canvas-operations";
import { toast } from "sonner";

export function FlipTool() {
  const {
    currentCanvasDataUrl,
    setCurrentCanvasDataUrl,
    flippedH,
    flippedV,
    toggleFlipH,
    toggleFlipV,
    pushHistory,
    addEditOperation,
  } = useNftEditorStore();

  const handleFlipHorizontal = useCallback(async () => {
    if (!currentCanvasDataUrl) return;
    try {
      const img = await loadImage(currentCanvasDataUrl);
      const sourceCanvas = imageToCanvas(img);
      const result = flipCanvas(sourceCanvas, "horizontal");
      const newDataUrl = canvasToBase64(result);
      setCurrentCanvasDataUrl(newDataUrl);
      toggleFlipH();
      const op = {
        type: "flip" as const,
        params: { direction: "horizontal" },
        timestamp: Date.now(),
      };
      pushHistory({ canvasDataUrl: newDataUrl, operation: op });
      addEditOperation(op);
      toast.success("Image flipped horizontally");
    } catch (error) {
      console.error("Flip failed", error);
      toast.error("Failed to flip image");
    }
  }, [
    currentCanvasDataUrl,
    setCurrentCanvasDataUrl,
    toggleFlipH,
    pushHistory,
    addEditOperation,
  ]);

  const handleFlipVertical = useCallback(async () => {
    if (!currentCanvasDataUrl) return;
    try {
      const img = await loadImage(currentCanvasDataUrl);
      const sourceCanvas = imageToCanvas(img);
      const result = flipCanvas(sourceCanvas, "vertical");
      const newDataUrl = canvasToBase64(result);
      setCurrentCanvasDataUrl(newDataUrl);
      toggleFlipV();
      const op = {
        type: "flip" as const,
        params: { direction: "vertical" },
        timestamp: Date.now(),
      };
      pushHistory({ canvasDataUrl: newDataUrl, operation: op });
      addEditOperation(op);
      toast.success("Image flipped vertically");
    } catch (error) {
      console.error("Flip failed", error);
      toast.error("Failed to flip image");
    }
  }, [
    currentCanvasDataUrl,
    setCurrentCanvasDataUrl,
    toggleFlipV,
    pushHistory,
    addEditOperation,
  ]);

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">Flip</h3>
        <p className="text-xs text-muted-foreground">
          Mirror the image horizontally or vertically.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Button
          variant={flippedH ? "default" : "outline"}
          size="lg"
          onClick={handleFlipHorizontal}
          disabled={!currentCanvasDataUrl}
          className="flex flex-col items-center gap-2 h-20"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M8 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3" />
            <path d="M16 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3" />
            <path d="M12 20v2" />
            <path d="M12 14v2" />
            <path d="M12 8v2" />
            <path d="M12 2v2" />
          </svg>
          <span className="text-xs">Horizontal</span>
        </Button>

        <Button
          variant={flippedV ? "default" : "outline"}
          size="lg"
          onClick={handleFlipVertical}
          disabled={!currentCanvasDataUrl}
          className="flex flex-col items-center gap-2 h-20"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M21 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v3" />
            <path d="M21 16v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3" />
            <path d="M4 12H2" />
            <path d="M10 12H8" />
            <path d="M16 12h-2" />
            <path d="M22 12h-2" />
          </svg>
          <span className="text-xs">Vertical</span>
        </Button>
      </div>

      <div className="flex flex-col gap-1 rounded-lg border border-border p-3">
        <p className="text-xs text-muted-foreground">
          Current state:{" "}
          <span className="font-medium text-foreground">
            {flippedH && flippedV
              ? "Flipped H + V"
              : flippedH
              ? "Flipped Horizontally"
              : flippedV
              ? "Flipped Vertically"
              : "No flip"}
          </span>
        </p>
        <p className="text-xs text-muted-foreground">
          Each click toggles the flip and is applied immediately.
        </p>
      </div>
    </div>
  );
}
