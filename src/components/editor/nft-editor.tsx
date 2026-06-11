"use client";

import { useEffect, useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import type { NftItem } from "@/types";
import { useNftEditorStore } from "@/hooks/use-nft-editor";
import { useAppStore } from "@/stores/app-store";
import { EditorCanvas } from "./editor-canvas";
import { EditorToolbar } from "./editor-toolbar";
import { BackgroundRemovalTool } from "./tools/background-removal";
import { ResizeTool } from "./tools/resize-tool";
import { RotateTool } from "./tools/rotate-tool";
import { FlipTool } from "./tools/flip-tool";
import { OpacityTool } from "./tools/opacity-tool";
import { BorderTool } from "./tools/border-tool";
import { FiltersTool } from "./tools/filters-tool";
import { CropShapeTool } from "./tools/crop-shape-tool";
import { AccessoriesTool } from "./tools/accessories-tool";
import { BrightnessTool } from "./tools/brightness-tool";
import { EraseTool } from "./tools/erase-tool";
import { savePreparedNft, getPreparedNft } from "@/lib/editor/indexeddb";
import { loadImage, imageToCanvas, canvasToBase64 } from "@/lib/editor/canvas-operations";

interface NftEditorProps {
  nft: NftItem;
  isPremium: boolean;
}

export function NftEditor({ nft, isPremium }: NftEditorProps) {
  const router = useRouter();
  const [premiumDialogOpen, setPremiumDialogOpen] = useState(false);
  const [loadingExisting, setLoadingExisting] = useState(true);
  const syncPreparedNft = useAppStore((s) => s.syncPreparedNft);

  const {
    setNft,
    setOriginalImageUrl,
    setCurrentCanvasDataUrl,
    currentCanvasDataUrl,
    activeTool,
    isSaving,
    setIsSaving,
    editOperations,
    resetEditor,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useNftEditorStore();

  // ─── Initialize editor with NFT image ──────────────────────

  useEffect(() => {
    const initEditor = async () => {
      resetEditor();
      setNft(nft);

      const existing = await getPreparedNft(nft.id);
      if (existing) {
        setOriginalImageUrl(nft.imageUrl);
        setCurrentCanvasDataUrl(existing.preparedImageBase64);
        setLoadingExisting(false);
        return;
      }

      try {
        const img = await loadImage(nft.imageUrl);
        const canvas = imageToCanvas(img);
        const dataUrl = canvasToBase64(canvas);

        setOriginalImageUrl(dataUrl);
        setCurrentCanvasDataUrl(dataUrl);

        triggerAutoBackgroundRemoval(dataUrl);
      } catch (error) {
        console.error("Failed to load NFT image:", error);
        toast.error("Failed to load image. Please try again.");
      }

      setLoadingExisting(false);
    };

    initEditor();

    return () => {
      resetEditor();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nft.id]);

  // ─── Auto background removal on open ───────────────────────

  const triggerAutoBackgroundRemoval = useCallback(
    async (dataUrl: string) => {
      const store = useNftEditorStore.getState();
      store.setBgRemovalLoading(true);

      try {
        const response = await fetch("/api/background-removal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image: dataUrl }),
        });

        if (!response.ok) {
          console.warn("Auto background removal failed, continuing without it");
          store.setBgRemovalLoading(false);
          return;
        }

        const data = await response.json();
        const resultDataUrl = data.image as string;

        store.setCurrentCanvasDataUrl(resultDataUrl);
        store.setBgRemoved(true);

        store.pushHistory({
          canvasDataUrl: resultDataUrl,
          operation: {
            type: "background-removal",
            params: { method: "auto", automatic: true },
            timestamp: Date.now(),
          },
        });

        store.addEditOperation({
          type: "background-removal",
          params: { method: "auto", automatic: true },
          timestamp: Date.now(),
        });

        toast.success("Background auto-removed");
      } catch (error) {
        console.warn("Auto background removal unavailable:", error);
      } finally {
        store.setBgRemovalLoading(false);
      }
    },
    []
  );

  // ─── Save prepared NFT ─────────────────────────────────────

  const handleSave = useCallback(async () => {
    if (!currentCanvasDataUrl || !nft) return;

    setIsSaving(true);
    try {
      await savePreparedNft(nft.id, {
        originalImageUrl: nft.imageUrl,
        preparedImageBase64: currentCanvasDataUrl,
        editOperations: editOperations,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });

      syncPreparedNft(nft.id, currentCanvasDataUrl);
      toast.success("Prepared NFT saved successfully");
    } catch (error) {
      console.error("Failed to save prepared NFT:", error);
      toast.error("Failed to save. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }, [currentCanvasDataUrl, nft, editOperations, setIsSaving, syncPreparedNft]);

  // ─── Render active tool panel ──────────────────────────────

  const renderToolPanel = () => {
    switch (activeTool) {
      case "background-removal": return <BackgroundRemovalTool />;
      case "resize": return <ResizeTool />;
      case "rotate": return <RotateTool />;
      case "flip": return <FlipTool />;
      case "opacity": return <OpacityTool />;
      case "border": return <BorderTool />;
      case "filters": return <FiltersTool />;
      case "crop-shape": return <CropShapeTool />;
      case "accessories": return <AccessoriesTool />;
      case "brightness": return <BrightnessTool />;
      case "erase": return <EraseTool />;
      default: return null;
    }
  };

  if (loadingExisting) {
    return (
      <div className="flex h-[calc(100vh-7.5rem)] flex-col items-center justify-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <p className="text-sm text-muted-foreground">Loading editor...</p>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-7.5rem)] flex-col">
      {/* Top bar */}
      <div className="flex items-center justify-between border-b border-border px-4 py-2">
        <div className="flex items-center gap-2 overflow-hidden">
          <Button variant="ghost" size="sm" onClick={() => router.back()}>
            <ChevronLeftIcon className="h-4 w-4" />
          </Button>
          <div className="truncate">
            <p className="truncate text-sm font-medium">{nft.name}</p>
            <p className="truncate text-xs text-muted-foreground">{nft.collection}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => undo()} disabled={!canUndo()} className="h-8 w-8">
            <UndoIcon className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => redo()} disabled={!canRedo()} className="h-8 w-8">
            <RedoIcon className="h-4 w-4" />
          </Button>
          <Button size="sm" onClick={handleSave} disabled={isSaving || !currentCanvasDataUrl}>
            {isSaving ? "Saving..." : "Save"}
          </Button>
        </div>
      </div>

      {/* Canvas */}
      <EditorCanvas className="flex-1" />

      {/* Tool panel */}
      {activeTool && (
        <div className="max-h-[40vh] overflow-y-auto border-t border-border">
          {renderToolPanel()}
        </div>
      )}

      {/* Toolbar */}
      <EditorToolbar isPremium={isPremium} onPremiumPrompt={() => setPremiumDialogOpen(true)} />

      {/* Premium dialog */}
      <Dialog open={premiumDialogOpen} onOpenChange={setPremiumDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Premium Feature</DialogTitle>
            <DialogDescription>
              This editing tool is available with a Premium subscription.
              Unlock advanced filters, shape cropping, accessories,
              brightness controls, and the erase brush.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <Badge>Color Filters</Badge>
              <Badge>Crop to Shape</Badge>
              <Badge>Accessories</Badge>
              <Badge>Brightness/Contrast</Badge>
              <Badge>Erase Brush</Badge>
            </div>
            <Button className="w-full" onClick={() => { setPremiumDialogOpen(false); router.push("/premium"); }}>
              Upgrade to Premium
            </Button>
            <Button variant="outline" className="w-full" onClick={() => setPremiumDialogOpen(false)}>
              Maybe Later
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ChevronLeftIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="m15 18-6-6 6-6" />
    </svg>
  );
}

function UndoIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M3 7v6h6" /><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
    </svg>
  );
}

function RedoIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M21 7v6h-6" /><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13" />
    </svg>
  );
}
