"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { NftPickerSheet } from "./nft-picker-sheet";
import type { NftItem, OverlayMode } from "@/types";

interface FaceSlotProps {
  faceIndex: number;
  label: string;
  assignedNft: NftItem | null;
  overlayMode: OverlayMode;
  onAssignNft: (faceIndex: number, nft: NftItem) => void;
  onRemoveNft: (faceIndex: number) => void;
  onChangeOverlayMode: (faceIndex: number, mode: OverlayMode) => void;
}

const OVERLAY_MODES: { value: OverlayMode; label: string; description: string }[] = [
  { value: "full_overlay", label: "Full", description: "NFT scaled over face" },
  { value: "contoured", label: "Contour", description: "Warped to face shape" },
  { value: "cutout", label: "Cutout", description: "Cropped to face silhouette" },
];

export function FaceSlot({
  faceIndex,
  label,
  assignedNft,
  overlayMode,
  onAssignNft,
  onRemoveNft,
  onChangeOverlayMode,
}: FaceSlotProps) {
  const [pickerOpen, setPickerOpen] = useState(false);

  function handleSelectNft(nft: NftItem) {
    onAssignNft(faceIndex, nft);
  }

  return (
    <>
      <div className="flex flex-col items-center gap-2">
        {/* Face label */}
        <span className="text-xs font-medium text-muted-foreground">{label}</span>

        {/* NFT thumbnail or empty slot */}
        <button
          onClick={() => setPickerOpen(true)}
          className="group relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-border transition-colors hover:border-primary"
        >
          {assignedNft ? (
            <>
              <img
                src={assignedNft.preparedImageUrl || assignedNft.imageUrl}
                alt={assignedNft.name}
                className="h-full w-full object-cover"
              />
              {/* Tap to change hint */}
              <div className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition-opacity group-hover:opacity-100">
                <span className="text-[10px] font-medium text-white">Change</span>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-1">
              <PlusIcon className="h-6 w-6 text-muted-foreground" />
              <span className="text-[10px] text-muted-foreground">Add NFT</span>
            </div>
          )}
        </button>

        {/* NFT name (truncated) */}
        {assignedNft && (
          <p className="max-w-[80px] truncate text-[10px] text-muted-foreground">
            {assignedNft.name}
          </p>
        )}

        {/* Overlay mode selector */}
        {assignedNft && (
          <div className="flex gap-1">
            {OVERLAY_MODES.map((mode) => (
              <button
                key={mode.value}
                onClick={() => onChangeOverlayMode(faceIndex, mode.value)}
                title={mode.description}
                className={`rounded px-1.5 py-0.5 text-[9px] font-medium transition-colors ${
                  overlayMode === mode.value
                    ? "bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        )}

        {/* Remove button */}
        {assignedNft && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onRemoveNft(faceIndex)}
            className="h-6 px-2 text-[10px] text-muted-foreground hover:text-destructive"
          >
            <XIcon className="mr-1 h-3 w-3" />
            Remove
          </Button>
        )}
      </div>

      {/* NFT picker sheet */}
      <NftPickerSheet
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onSelectNft={handleSelectNft}
        currentNftId={assignedNft?.id}
        faceLabel={label}
      />
    </>
  );
}

function PlusIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

function XIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}
