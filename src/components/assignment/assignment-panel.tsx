"use client";

import { useState, useMemo, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FaceSlot } from "./face-slot";
import { Minimap } from "./minimap";
import { detectFaceLayout, getGridDimensions } from "./layout-detector";
import { useAppStore } from "@/stores/app-store";
import type { FaceDetection, FaceAssignment, NftItem, OverlayMode } from "@/types";

interface AssignmentPanelProps {
  photoSrc: string;
  faces: FaceDetection[];
  onConfirm: (assignments: FaceAssignment[]) => void;
  onRetake: () => void;
}

export function AssignmentPanel({
  photoSrc,
  faces,
  onConfirm,
  onRetake,
}: AssignmentPanelProps) {
  const nfts = useAppStore((s) => s.nfts);
  const storeFaceAssignments = useAppStore((s) => s.faceAssignments);
  const setStoreFaceAssignments = useAppStore((s) => s.setFaceAssignments);
  const updateStoreFaceAssignment = useAppStore((s) => s.updateFaceAssignment);

  // Analyze layout
  const layoutResult = useMemo(() => detectFaceLayout(faces), [faces]);
  const gridDims = useMemo(
    () => getGridDimensions(layoutResult.layout, layoutResult.labeledFaces.length),
    [layoutResult]
  );

  // Local state for "Same for All" toggle
  const [sameForAll, setSameForAll] = useState(false);

  // Initialize assignments if not already set
  useMemo(() => {
    if (storeFaceAssignments.length !== layoutResult.labeledFaces.length) {
      const initial: FaceAssignment[] = layoutResult.labeledFaces.map((lf) => ({
        faceIndex: lf.face.index,
        nft: null,
        overlayMode: "full_overlay" as OverlayMode,
      }));

      // Auto-assign for single face if NFTs are available
      if (initial.length === 1 && nfts.length > 0) {
        initial[0].nft = nfts[0];
      }

      setStoreFaceAssignments(initial);
    }
  }, [layoutResult.labeledFaces, nfts, storeFaceAssignments.length, setStoreFaceAssignments]);

  const assignments = storeFaceAssignments;

  // --- Handlers ---

  const handleAssignNft = useCallback(
    (faceIndex: number, nft: NftItem) => {
      if (sameForAll) {
        // Apply same NFT to all faces
        const updated = assignments.map((a) => ({ ...a, nft }));
        setStoreFaceAssignments(updated);
      } else {
        updateStoreFaceAssignment(faceIndex, { nft });
      }
    },
    [sameForAll, assignments, setStoreFaceAssignments, updateStoreFaceAssignment]
  );

  const handleRemoveNft = useCallback(
    (faceIndex: number) => {
      updateStoreFaceAssignment(faceIndex, { nft: null });
    },
    [updateStoreFaceAssignment]
  );

  const handleChangeOverlayMode = useCallback(
    (faceIndex: number, mode: OverlayMode) => {
      if (sameForAll) {
        const updated = assignments.map((a) => ({ ...a, overlayMode: mode }));
        setStoreFaceAssignments(updated);
      } else {
        updateStoreFaceAssignment(faceIndex, { overlayMode: mode });
      }
    },
    [sameForAll, assignments, setStoreFaceAssignments, updateStoreFaceAssignment]
  );

  const handleRandomize = useCallback(() => {
    if (nfts.length === 0) return;

    const shuffled = [...nfts].sort(() => Math.random() - 0.5);
    const updated = assignments.map((a, i) => ({
      ...a,
      nft: shuffled[i % shuffled.length],
    }));
    setStoreFaceAssignments(updated);
  }, [nfts, assignments, setStoreFaceAssignments]);

  const handleSwap = useCallback(() => {
    if (assignments.length < 2) return;

    // Rotate NFTs: each face gets the next face's NFT
    const nftList = assignments.map((a) => a.nft);
    const rotated = [nftList[nftList.length - 1], ...nftList.slice(0, -1)];
    const updated = assignments.map((a, i) => ({ ...a, nft: rotated[i] }));
    setStoreFaceAssignments(updated);
  }, [assignments, setStoreFaceAssignments]);

  const handleBulkAssign = useCallback(
    (nft: NftItem) => {
      const updated = assignments.map((a) => ({ ...a, nft }));
      setStoreFaceAssignments(updated);
    },
    [assignments, setStoreFaceAssignments]
  );

  const handleSameForAllToggle = useCallback(() => {
    const newValue = !sameForAll;
    setSameForAll(newValue);

    // If toggling on and first face has an NFT, apply it to all
    if (newValue && assignments.length > 0 && assignments[0].nft) {
      const nft = assignments[0].nft;
      const mode = assignments[0].overlayMode;
      const updated = assignments.map((a) => ({ ...a, nft, overlayMode: mode }));
      setStoreFaceAssignments(updated);
    }
  }, [sameForAll, assignments, setStoreFaceAssignments]);

  const allAssigned = assignments.length > 0 && assignments.every((a) => a.nft !== null);
  const assignedCount = assignments.filter((a) => a.nft !== null).length;

  // --- Build slot grid based on layout ---

  function renderSlotGrid() {
    const { rows, cols } = gridDims;

    // Build a 2D grid for slot placement
    const grid: (typeof layoutResult.labeledFaces[0] | null)[][] = Array.from(
      { length: rows },
      () => Array(cols).fill(null)
    );

    for (const lf of layoutResult.labeledFaces) {
      const { row, col } = lf.slotPosition;
      if (row < rows && col < cols) {
        grid[row][col] = lf;
      }
    }

    return (
      <div className="flex flex-col items-center gap-4">
        {grid.map((rowSlots, rowIndex) => (
          <div key={rowIndex} className="flex items-start justify-center gap-4">
            {rowSlots.map((slot, colIndex) => {
              if (!slot) {
                // Empty cell in the grid (for triangle layout)
                return <div key={colIndex} className="h-20 w-20" />;
              }

              const assignment = assignments.find(
                (a) => a.faceIndex === slot.face.index
              );

              return (
                <FaceSlot
                  key={slot.face.index}
                  faceIndex={slot.face.index}
                  label={slot.label}
                  assignedNft={assignment?.nft ?? null}
                  overlayMode={assignment?.overlayMode ?? "full_overlay"}
                  onAssignNft={handleAssignNft}
                  onRemoveNft={handleRemoveNft}
                  onChangeOverlayMode={handleChangeOverlayMode}
                />
              );
            })}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold">Assign NFTs</h2>
          <p className="text-xs text-muted-foreground">
            {layoutResult.labeledFaces.length} face{layoutResult.labeledFaces.length !== 1 ? "s" : ""} detected
            {" "}
            <Badge variant="outline" className="ml-1 text-[10px]">
              {layoutResult.layout}
            </Badge>
          </p>
        </div>
        <Badge variant={allAssigned ? "default" : "secondary"}>
          {assignedCount}/{layoutResult.labeledFaces.length}
        </Badge>
      </div>

      {/* Main content: minimap + slots */}
      <div className="flex gap-4">
        {/* Minimap on the left */}
        <div className="shrink-0">
          <Minimap
            photoSrc={photoSrc}
            faces={layoutResult.labeledFaces.map((lf) => lf.face)}
            assignments={assignments}
            width={140}
            height={180}
          />
        </div>

        {/* Slots on the right */}
        <div className="flex flex-1 items-center justify-center">
          {renderSlotGrid()}
        </div>
      </div>

      {/* Common controls */}
      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
        {/* Randomize */}
        <Button
          variant="outline"
          size="sm"
          onClick={handleRandomize}
          disabled={nfts.length === 0}
          className="text-xs"
        >
          <ShuffleIcon className="mr-1 h-3.5 w-3.5" />
          Randomize
        </Button>

        {/* Swap / Rotate (only for 2+ faces) */}
        {assignments.length >= 2 && (
          <Button
            variant="outline"
            size="sm"
            onClick={handleSwap}
            disabled={assignedCount < 2}
            className="text-xs"
          >
            <SwapIcon className="mr-1 h-3.5 w-3.5" />
            {assignments.length === 2 ? "Swap" : "Rotate"}
          </Button>
        )}

        {/* Same for All toggle */}
        {assignments.length >= 2 && (
          <button
            onClick={handleSameForAllToggle}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
              sameForAll
                ? "bg-primary text-primary-foreground"
                : "bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            <div
              className={`h-3 w-5 rounded-full transition-colors ${
                sameForAll ? "bg-primary-foreground/30" : "bg-border"
              }`}
            >
              <div
                className={`h-3 w-3 rounded-full bg-white transition-transform ${
                  sameForAll ? "translate-x-2" : "translate-x-0"
                }`}
              />
            </div>
            Same for all
          </button>
        )}

        {/* Bulk assign (4 faces) */}
        {assignments.length === 4 && nfts.length > 0 && !sameForAll && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleBulkAssign(nfts[0])}
            className="text-xs"
          >
            <GridIcon className="mr-1 h-3.5 w-3.5" />
            Bulk Assign
          </Button>
        )}
      </div>

      {/* Action buttons */}
      <div className="flex gap-3 border-t border-border pt-3">
        <Button variant="outline" onClick={onRetake} className="flex-1">
          Retake
        </Button>
        <Button
          onClick={() => onConfirm(assignments)}
          disabled={!allAssigned}
          className="flex-1"
        >
          {allAssigned ? "Render" : `Assign ${assignments.length - assignedCount} more`}
        </Button>
      </div>
    </div>
  );
}

// --- Inline icons ---

function ShuffleIcon({ className }: { className?: string }) {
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
      <polyline points="16 3 21 3 21 8" />
      <line x1="4" y1="20" x2="21" y2="3" />
      <polyline points="21 16 21 21 16 21" />
      <line x1="15" y1="15" x2="21" y2="21" />
      <line x1="4" y1="4" x2="9" y2="9" />
    </svg>
  );
}

function SwapIcon({ className }: { className?: string }) {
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
      <polyline points="17 1 21 5 17 9" />
      <path d="M3 11V9a4 4 0 0 1 4-4h14" />
      <polyline points="7 23 3 19 7 15" />
      <path d="M21 13v2a4 4 0 0 1-4 4H3" />
    </svg>
  );
}

function GridIcon({ className }: { className?: string }) {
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
      <rect width="7" height="7" x="3" y="3" rx="1" />
      <rect width="7" height="7" x="14" y="3" rx="1" />
      <rect width="7" height="7" x="14" y="14" rx="1" />
      <rect width="7" height="7" x="3" y="14" rx="1" />
    </svg>
  );
}
