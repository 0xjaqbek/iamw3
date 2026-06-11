"use client";

import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { useNftEditorStore } from "@/hooks/use-nft-editor";
import {
  loadImage,
  imageToCanvas,
  canvasToBase64,
  applyFilter,
} from "@/lib/editor/canvas-operations";
import type { FilterType } from "@/lib/editor/canvas-operations";
import { toast } from "sonner";

const FILTERS: { label: string; value: FilterType }[] = [
  { label: "Grayscale", value: "grayscale" },
  { label: "Sepia", value: "sepia" },
  { label: "Neon", value: "neon" },
  { label: "Invert", value: "invert" },
  { label: "Warm", value: "warm" },
  { label: "Cool", value: "cool" },
  { label: "Vintage", value: "vintage" },
];

export function FiltersTool() {
  const {
    currentCanvasDataUrl,
    setCurrentCanvasDataUrl,
    activeFilter,
    setActiveFilter,
    pushHistory,
    addEditOperation,
  } = useNftEditorStore();

  const handleApply = useCallback(async () => {
    if (!currentCanvasDataUrl || !activeFilter) return;
    try {
      const img = await loadImage(currentCanvasDataUrl);
      const sourceCanvas = imageToCanvas(img);
      const result = applyFilter(sourceCanvas, activeFilter);
      const newDataUrl = canvasToBase64(result);
      setCurrentCanvasDataUrl(newDataUrl);
      const op = {
        type: "filter" as const,
        params: { filter: activeFilter },
        timestamp: Date.now(),
      };
      pushHistory({ canvasDataUrl: newDataUrl, operation: op });
      addEditOperation(op);
      toast.success(`${activeFilter} filter applied`);
    } catch (error) {
      console.error("Filter apply failed", error);
      toast.error("Failed to apply filter");
    }
  }, [
    currentCanvasDataUrl,
    activeFilter,
    setCurrentCanvasDataUrl,
    pushHistory,
    addEditOperation,
  ]);

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">Color Filters</h3>
        <p className="text-xs text-muted-foreground">
          Apply a color filter to transform the look of your NFT.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <Button
          variant={activeFilter === null ? "default" : "outline"}
          size="sm"
          onClick={() => setActiveFilter(null)}
        >
          None
        </Button>
        {FILTERS.map(({ label, value }) => (
          <Button
            key={value}
            variant={activeFilter === value ? "default" : "outline"}
            size="sm"
            onClick={() => setActiveFilter(value)}
          >
            {label}
          </Button>
        ))}
      </div>

      <Button
        variant="default"
        size="default"
        onClick={handleApply}
        disabled={!currentCanvasDataUrl || !activeFilter}
        className="w-full"
      >
        Apply Filter
      </Button>
    </div>
  );
}
