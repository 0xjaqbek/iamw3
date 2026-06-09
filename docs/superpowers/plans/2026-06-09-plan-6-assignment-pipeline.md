# Plan 6: Face-to-NFT Assignment & Full Pipeline

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the face-to-NFT assignment UI that adapts to 1-4 detected faces, and wire the complete end-to-end pipeline from camera capture through server-side rendering to the final downloadable/shareable image.

**Architecture:** After photo capture and client-side face detection (Plan 3), the assignment panel renders face slots matching the spatial arrangement of detected faces. Users assign NFTs from their collection via a bottom sheet picker, configure overlay modes per face, and preview assignments on a minimap. On confirmation, the `useRenderPipeline` hook packages the photo, face coordinates, and assignments into a `RenderRequest`, sends it to the FastAPI backend via the API client (Plan 4), displays progress, and presents the final rendered image with download and share options.

**Tech Stack:** React 19, TypeScript, Zustand v5, shadcn/ui (Sheet, Button, Badge, Card, Tabs, Dialog), Tailwind CSS v4, Web Share API, canvas for minimap rendering

---

## File Structure

```
src/
├── components/
│   ├── assignment/
│   │   ├── assignment-panel.tsx       # Main assignment UI, adapts by face count
│   │   ├── face-slot.tsx              # Individual face slot with NFT picker trigger
│   │   ├── nft-picker-sheet.tsx       # Bottom sheet to browse & pick an NFT
│   │   ├── minimap.tsx                # Photo preview canvas with face/NFT overlays
│   │   └── layout-detector.ts         # Pure function: detect face spatial arrangement
│   └── pipeline/
│       ├── render-progress.tsx        # Loading/progress indicator during server render
│       └── result-view.tsx            # Final image display with download/share actions
├── hooks/
│   └── use-render-pipeline.ts         # Orchestrates capture -> assign -> render -> result
└── app/
    └── camera/
        └── page.tsx                   # Updated to integrate assignment + render flow
```

---

### Task 1: Create Layout Detector Utility

**Files:**
- Create: `src/components/assignment/layout-detector.ts`

This pure utility analyzes face bounding boxes and determines their spatial arrangement (labels and layout type) so the assignment UI can render matching slots.

- [ ] **Step 1: Create the layout detector**

Create `src/components/assignment/layout-detector.ts`:
```ts
import type { FaceDetection } from "@/types";

export type FaceLayout =
  | "single"
  | "horizontal"    // left-right row
  | "vertical"      // top-bottom column
  | "triangle"      // 2 top + 1 bottom, or 1 top + 2 bottom
  | "grid"          // 2x2
  | "row";          // 3-4 in a line

export interface LayoutResult {
  layout: FaceLayout;
  labeledFaces: LabeledFace[];
}

export interface LabeledFace {
  face: FaceDetection;
  label: string;
  slotPosition: { row: number; col: number };
}

/**
 * Analyze detected faces and determine their spatial arrangement.
 * Assigns human-readable labels (Left, Right, Top-Left, etc.) and
 * slot positions for the assignment UI grid.
 *
 * Faces are limited to a maximum of 4 (largest by area if more).
 */
export function detectFaceLayout(faces: FaceDetection[]): LayoutResult {
  if (faces.length === 0) {
    return { layout: "single", labeledFaces: [] };
  }

  // Keep only the 4 largest faces by area
  const sorted = [...faces]
    .sort((a, b) => b.width * b.height - a.width * a.height)
    .slice(0, 4);

  if (sorted.length === 1) {
    return buildSingleLayout(sorted[0]);
  }

  if (sorted.length === 2) {
    return buildTwoFaceLayout(sorted);
  }

  if (sorted.length === 3) {
    return buildThreeFaceLayout(sorted);
  }

  return buildFourFaceLayout(sorted);
}

function buildSingleLayout(face: FaceDetection): LayoutResult {
  return {
    layout: "single",
    labeledFaces: [
      {
        face: { ...face, label: "Face" },
        label: "Face",
        slotPosition: { row: 0, col: 0 },
      },
    ],
  };
}

function buildTwoFaceLayout(faces: FaceDetection[]): LayoutResult {
  const [a, b] = faces;
  const centerA = { x: a.x + a.width / 2, y: a.y + a.height / 2 };
  const centerB = { x: b.x + b.width / 2, y: b.y + b.height / 2 };

  const dx = Math.abs(centerA.x - centerB.x);
  const dy = Math.abs(centerA.y - centerB.y);

  if (dy > dx * 1.5) {
    // Vertically arranged
    const [top, bottom] =
      centerA.y < centerB.y ? [a, b] : [b, a];
    return {
      layout: "vertical",
      labeledFaces: [
        { face: { ...top, label: "Top" }, label: "Top", slotPosition: { row: 0, col: 0 } },
        { face: { ...bottom, label: "Bottom" }, label: "Bottom", slotPosition: { row: 1, col: 0 } },
      ],
    };
  }

  // Horizontally arranged (default for 2 faces)
  const [left, right] =
    centerA.x < centerB.x ? [a, b] : [b, a];
  return {
    layout: "horizontal",
    labeledFaces: [
      { face: { ...left, label: "Left" }, label: "Left", slotPosition: { row: 0, col: 0 } },
      { face: { ...right, label: "Right" }, label: "Right", slotPosition: { row: 0, col: 1 } },
    ],
  };
}

function buildThreeFaceLayout(faces: FaceDetection[]): LayoutResult {
  const centers = faces.map((f) => ({
    face: f,
    cx: f.x + f.width / 2,
    cy: f.y + f.height / 2,
  }));

  // Sort by x to check horizontal spread
  const byX = [...centers].sort((a, b) => a.cx - b.cx);
  const byY = [...centers].sort((a, b) => a.cy - b.cy);

  const xSpread = byX[2].cx - byX[0].cx;
  const ySpread = byY[2].cy - byY[0].cy;

  if (ySpread > xSpread * 0.6) {
    // Triangular arrangement: determine which way the triangle points
    // Find the one face that is alone on its row
    const midY = (byY[0].cy + byY[2].cy) / 2;
    const topGroup = centers.filter((c) => c.cy < midY);
    const bottomGroup = centers.filter((c) => c.cy >= midY);

    if (topGroup.length === 1 && bottomGroup.length === 2) {
      // Inverted triangle: 1 top, 2 bottom
      const top = topGroup[0];
      const [bl, br] = bottomGroup.sort((a, b) => a.cx - b.cx);
      return {
        layout: "triangle",
        labeledFaces: [
          { face: { ...top.face, label: "Top" }, label: "Top", slotPosition: { row: 0, col: 1 } },
          { face: { ...bl.face, label: "Bottom-Left" }, label: "Bottom-Left", slotPosition: { row: 1, col: 0 } },
          { face: { ...br.face, label: "Bottom-Right" }, label: "Bottom-Right", slotPosition: { row: 1, col: 2 } },
        ],
      };
    }

    if (topGroup.length === 2 && bottomGroup.length === 1) {
      // Normal triangle: 2 top, 1 bottom
      const [tl, tr] = topGroup.sort((a, b) => a.cx - b.cx);
      const bottom = bottomGroup[0];
      return {
        layout: "triangle",
        labeledFaces: [
          { face: { ...tl.face, label: "Top-Left" }, label: "Top-Left", slotPosition: { row: 0, col: 0 } },
          { face: { ...tr.face, label: "Top-Right" }, label: "Top-Right", slotPosition: { row: 0, col: 2 } },
          { face: { ...bottom.face, label: "Bottom" }, label: "Bottom", slotPosition: { row: 1, col: 1 } },
        ],
      };
    }
  }

  // Default: horizontal row (Left / Center / Right)
  const [left, center, right] = byX;
  return {
    layout: "row",
    labeledFaces: [
      { face: { ...left.face, label: "Left" }, label: "Left", slotPosition: { row: 0, col: 0 } },
      { face: { ...center.face, label: "Center" }, label: "Center", slotPosition: { row: 0, col: 1 } },
      { face: { ...right.face, label: "Right" }, label: "Right", slotPosition: { row: 0, col: 2 } },
    ],
  };
}

function buildFourFaceLayout(faces: FaceDetection[]): LayoutResult {
  const centers = faces.map((f) => ({
    face: f,
    cx: f.x + f.width / 2,
    cy: f.y + f.height / 2,
  }));

  const byX = [...centers].sort((a, b) => a.cx - b.cx);
  const byY = [...centers].sort((a, b) => a.cy - b.cy);

  const xSpread = byX[3].cx - byX[0].cx;
  const ySpread = byY[3].cy - byY[0].cy;

  if (ySpread > xSpread * 0.4) {
    // Grid arrangement (2x2): split into top and bottom halves
    const midY = (byY[0].cy + byY[3].cy) / 2;
    const topRow = centers.filter((c) => c.cy < midY).sort((a, b) => a.cx - b.cx);
    const bottomRow = centers.filter((c) => c.cy >= midY).sort((a, b) => a.cx - b.cx);

    // Ensure we have 2 in each row; if not, fall back to row layout
    if (topRow.length === 2 && bottomRow.length === 2) {
      return {
        layout: "grid",
        labeledFaces: [
          { face: { ...topRow[0].face, label: "Top-Left" }, label: "Top-Left", slotPosition: { row: 0, col: 0 } },
          { face: { ...topRow[1].face, label: "Top-Right" }, label: "Top-Right", slotPosition: { row: 0, col: 1 } },
          { face: { ...bottomRow[0].face, label: "Bottom-Left" }, label: "Bottom-Left", slotPosition: { row: 1, col: 0 } },
          { face: { ...bottomRow[1].face, label: "Bottom-Right" }, label: "Bottom-Right", slotPosition: { row: 1, col: 1 } },
        ],
      };
    }
  }

  // Default: horizontal row
  const sorted = [...centers].sort((a, b) => a.cx - b.cx);
  const rowLabels = ["Far Left", "Left", "Right", "Far Right"];
  return {
    layout: "row",
    labeledFaces: sorted.map((c, i) => ({
      face: { ...c.face, label: rowLabels[i] },
      label: rowLabels[i],
      slotPosition: { row: 0, col: i },
    })),
  };
}

/**
 * Calculate the grid dimensions needed to display slots for a given layout.
 */
export function getGridDimensions(layout: FaceLayout, faceCount: number): { rows: number; cols: number } {
  switch (layout) {
    case "single":
      return { rows: 1, cols: 1 };
    case "horizontal":
      return { rows: 1, cols: 2 };
    case "vertical":
      return { rows: 2, cols: 1 };
    case "triangle":
      return { rows: 2, cols: 3 };
    case "grid":
      return { rows: 2, cols: 2 };
    case "row":
      return { rows: 1, cols: faceCount };
    default:
      return { rows: 1, cols: faceCount };
  }
}
```

- [ ] **Step 2: Verify the file compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors. The file is pure TypeScript with no framework dependencies beyond the shared `FaceDetection` type.

- [ ] **Step 3: Commit**

```bash
git add src/components/assignment/layout-detector.ts
git commit -m "feat: add face layout detection utility for assignment UI"
```

---

### Task 2: Create the NFT Picker Bottom Sheet

**Files:**
- Create: `src/components/assignment/nft-picker-sheet.tsx`

The NFT picker is a bottom sheet that displays the user's NFT collection in a scrollable grid. The user taps an NFT to assign it to the currently selected face slot.

- [ ] **Step 1: Create the NFT picker sheet component**

Create `src/components/assignment/nft-picker-sheet.tsx`:
```tsx
"use client";

import { useState, useMemo } from "react";
import Image from "next/image";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAppStore } from "@/stores/app-store";
import type { NftItem, Chain } from "@/types";

interface NftPickerSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectNft: (nft: NftItem) => void;
  currentNftId?: string;
  faceLabel: string;
}

const CHAIN_LABELS: Record<Chain, string> = {
  ethereum: "ETH",
  polygon: "POLY",
  arbitrum: "ARB",
  optimism: "OP",
  base: "BASE",
  solana: "SOL",
  bitcoin: "BTC",
  ton: "TON",
};

const CHAIN_COLORS: Record<Chain, string> = {
  ethereum: "bg-blue-600",
  polygon: "bg-purple-600",
  arbitrum: "bg-sky-600",
  optimism: "bg-red-600",
  base: "bg-blue-500",
  solana: "bg-green-500",
  bitcoin: "bg-orange-500",
  ton: "bg-cyan-500",
};

export function NftPickerSheet({
  open,
  onOpenChange,
  onSelectNft,
  currentNftId,
  faceLabel,
}: NftPickerSheetProps) {
  const nfts = useAppStore((s) => s.nfts);
  const nftsLoading = useAppStore((s) => s.nftsLoading);

  const [searchQuery, setSearchQuery] = useState("");
  const [chainFilter, setChainFilter] = useState<Chain | "all">("all");

  const filteredNfts = useMemo(() => {
    let result = nfts;

    if (chainFilter !== "all") {
      result = result.filter((nft) => nft.chain === chainFilter);
    }

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (nft) =>
          nft.name.toLowerCase().includes(query) ||
          nft.collection.toLowerCase().includes(query)
      );
    }

    return result;
  }, [nfts, chainFilter, searchQuery]);

  // Collect unique chains from the user's NFTs
  const availableChains = useMemo(() => {
    const chains = new Set(nfts.map((nft) => nft.chain));
    return Array.from(chains) as Chain[];
  }, [nfts]);

  function handleSelect(nft: NftItem) {
    onSelectNft(nft);
    onOpenChange(false);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="h-[75vh] rounded-t-2xl">
        <SheetHeader className="pb-2">
          <SheetTitle>Pick NFT for {faceLabel}</SheetTitle>
        </SheetHeader>

        {/* Search input */}
        <div className="px-1 pb-3">
          <input
            type="text"
            placeholder="Search by name or collection..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        {/* Chain filter chips */}
        {availableChains.length > 1 && (
          <div className="flex gap-2 overflow-x-auto px-1 pb-3">
            <button
              onClick={() => setChainFilter("all")}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                chainFilter === "all"
                  ? "bg-primary text-primary-foreground"
                  : "bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              All
            </button>
            {availableChains.map((chain) => (
              <button
                key={chain}
                onClick={() => setChainFilter(chain)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  chainFilter === chain
                    ? "bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {CHAIN_LABELS[chain]}
              </button>
            ))}
          </div>
        )}

        {/* NFT grid */}
        <div className="flex-1 overflow-y-auto px-1">
          {nftsLoading ? (
            <div className="flex flex-col items-center justify-center py-12">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              <p className="mt-3 text-sm text-muted-foreground">Loading NFTs...</p>
            </div>
          ) : filteredNfts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12">
              <p className="text-sm text-muted-foreground">
                {nfts.length === 0
                  ? "No NFTs found. Connect a wallet or paste an address in the Collection tab."
                  : "No NFTs match your search."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2 pb-4">
              {filteredNfts.map((nft) => {
                const isSelected = nft.id === currentNftId;
                const imageUrl = nft.preparedImageUrl || nft.imageUrl;

                return (
                  <button
                    key={nft.id}
                    onClick={() => handleSelect(nft)}
                    className={`group relative aspect-square overflow-hidden rounded-xl border-2 transition-all ${
                      isSelected
                        ? "border-primary ring-2 ring-primary/30"
                        : "border-transparent hover:border-border"
                    }`}
                  >
                    <Image
                      src={imageUrl}
                      alt={nft.name}
                      fill
                      className="object-cover"
                      sizes="(max-width: 768px) 33vw, 120px"
                    />

                    {/* Prepared badge */}
                    {nft.preparedImageUrl && (
                      <div className="absolute left-1 top-1">
                        <Badge variant="secondary" className="px-1 py-0 text-[10px]">
                          Edited
                        </Badge>
                      </div>
                    )}

                    {/* Chain badge */}
                    <div className="absolute right-1 top-1">
                      <span
                        className={`inline-block rounded px-1 py-0.5 text-[9px] font-bold text-white ${CHAIN_COLORS[nft.chain]}`}
                      >
                        {CHAIN_LABELS[nft.chain]}
                      </span>
                    </div>

                    {/* Name overlay on hover/focus */}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-1.5 pb-1.5 pt-4 opacity-0 transition-opacity group-hover:opacity-100 group-focus:opacity-100">
                      <p className="truncate text-xs font-medium text-white">
                        {nft.name}
                      </p>
                      <p className="truncate text-[10px] text-white/70">
                        {nft.collection}
                      </p>
                    </div>

                    {/* Selected check */}
                    {isSelected && (
                      <div className="absolute inset-0 flex items-center justify-center bg-primary/20">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary">
                          <CheckIcon className="h-5 w-5 text-primary-foreground" />
                        </div>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}
```

- [ ] **Step 2: Verify the component compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors. The sheet uses shadcn/ui Sheet (installed in Plan 1) and the Zustand store.

- [ ] **Step 3: Commit**

```bash
git add src/components/assignment/nft-picker-sheet.tsx
git commit -m "feat: add NFT picker bottom sheet for face assignment"
```

---

### Task 3: Create the Face Slot Component

**Files:**
- Create: `src/components/assignment/face-slot.tsx`

Each face slot represents one detected face. It shows the assigned NFT thumbnail (or an empty placeholder), the face label, an overlay mode selector, and a remove button. Tapping the slot opens the NFT picker.

- [ ] **Step 1: Create the face slot component**

Create `src/components/assignment/face-slot.tsx`:
```tsx
"use client";

import { useState } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
              <Image
                src={assignedNft.preparedImageUrl || assignedNft.imageUrl}
                alt={assignedNft.name}
                fill
                className="object-cover"
                sizes="80px"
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
```

- [ ] **Step 2: Verify the component compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/assignment/face-slot.tsx
git commit -m "feat: add face slot component with NFT picker and overlay mode selector"
```

---

### Task 4: Create the Minimap Preview

**Files:**
- Create: `src/components/assignment/minimap.tsx`

The minimap renders the captured photo on a small canvas with face bounding boxes and assigned NFT thumbnails overlaid, giving the user a quick visual preview of how their assignments map onto the photo.

- [ ] **Step 1: Create the minimap component**

Create `src/components/assignment/minimap.tsx`:
```tsx
"use client";

import { useRef, useEffect, useCallback } from "react";
import type { FaceDetection, FaceAssignment, NftItem } from "@/types";

interface MinimapProps {
  photoSrc: string;
  faces: FaceDetection[];
  assignments: FaceAssignment[];
  width?: number;
  height?: number;
  className?: string;
}

// Cache loaded images to avoid re-fetching on each render
const imageCache = new Map<string, HTMLImageElement>();

function loadImage(src: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(src);
  if (cached && cached.complete) {
    return Promise.resolve(cached);
  }

  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      imageCache.set(src, img);
      resolve(img);
    };
    img.onerror = reject;
    img.src = src;
  });
}

export function Minimap({
  photoSrc,
  faces,
  assignments,
  width = 200,
  height = 260,
  className,
}: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const draw = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Load the background photo
    let photo: HTMLImageElement;
    try {
      photo = await loadImage(photoSrc);
    } catch {
      return;
    }

    // Calculate scale to fit photo in canvas
    const scaleX = width / photo.naturalWidth;
    const scaleY = height / photo.naturalHeight;
    const scale = Math.min(scaleX, scaleY);

    const drawW = photo.naturalWidth * scale;
    const drawH = photo.naturalHeight * scale;
    const offsetX = (width - drawW) / 2;
    const offsetY = (height - drawH) / 2;

    // Clear and draw photo
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#0a0a0a";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(photo, offsetX, offsetY, drawW, drawH);

    // Draw face bounding boxes and NFT thumbnails
    for (const face of faces) {
      const fx = offsetX + face.x * scale;
      const fy = offsetY + face.y * scale;
      const fw = face.width * scale;
      const fh = face.height * scale;

      // Find assignment for this face
      const assignment = assignments.find((a) => a.faceIndex === face.index);

      if (assignment?.nft) {
        // Draw NFT thumbnail over the face
        try {
          const nftImageUrl = assignment.nft.preparedImageUrl || assignment.nft.imageUrl;
          const nftImg = await loadImage(nftImageUrl);
          ctx.globalAlpha = 0.85;
          ctx.drawImage(nftImg, fx, fy, fw, fh);
          ctx.globalAlpha = 1.0;
        } catch {
          // If NFT image fails to load, draw a colored box
          ctx.fillStyle = "rgba(99, 102, 241, 0.5)";
          ctx.fillRect(fx, fy, fw, fh);
        }

        // Green border for assigned faces
        ctx.strokeStyle = "#22c55e";
        ctx.lineWidth = 2;
        ctx.strokeRect(fx, fy, fw, fh);
      } else {
        // Dashed border for unassigned faces
        ctx.strokeStyle = "#f59e0b";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(fx, fy, fw, fh);
        ctx.setLineDash([]);
      }

      // Draw face label
      ctx.fillStyle = assignment?.nft ? "#22c55e" : "#f59e0b";
      ctx.font = `bold ${Math.max(9, 10 * scale)}px sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(face.label, fx + fw / 2, fy - 3);
    }
  }, [photoSrc, faces, assignments, width, height]);

  useEffect(() => {
    draw();
  }, [draw]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className={`rounded-xl border border-border ${className ?? ""}`}
    />
  );
}
```

- [ ] **Step 2: Verify the component compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/assignment/minimap.tsx
git commit -m "feat: add minimap preview component for face assignment visualization"
```

---

### Task 5: Create the Main Assignment Panel

**Files:**
- Create: `src/components/assignment/assignment-panel.tsx`

This is the primary assignment UI that composes the layout detector, face slots, minimap, and common controls (Randomize, Same for All, Swap). It adapts its rendering based on detected face count and spatial arrangement.

- [ ] **Step 1: Create the assignment panel component**

Create `src/components/assignment/assignment-panel.tsx`:
```tsx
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
      const initial: FaceAssignment[] = layoutResult.labeledFaces.map((lf, i) => ({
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
```

- [ ] **Step 2: Verify the component compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/assignment/assignment-panel.tsx
git commit -m "feat: add assignment panel with adaptive layout, controls, and minimap"
```

---

### Task 6: Create the Render Pipeline Hook

**Files:**
- Create: `src/hooks/use-render-pipeline.ts`

This hook orchestrates the full pipeline: packaging the render request, sending it to the FastAPI backend, tracking progress, and returning the rendered result. It handles error states, retries, and freemium render count enforcement.

- [ ] **Step 1: Create the render pipeline hook**

Create `src/hooks/use-render-pipeline.ts`:
```ts
"use client";

import { useState, useCallback, useRef } from "react";
import type { FaceDetection, FaceAssignment, RenderRequest, RenderResponse } from "@/types";

export type PipelineStage =
  | "idle"
  | "preparing"
  | "uploading"
  | "processing"
  | "downloading"
  | "complete"
  | "error";

export interface PipelineState {
  stage: PipelineStage;
  progress: number;          // 0-100
  message: string;
  result: RenderResponse | null;
  error: string | null;
}

const STAGE_MESSAGES: Record<PipelineStage, string> = {
  idle: "",
  preparing: "Preparing image data...",
  uploading: "Uploading to server...",
  processing: "Rendering NFT overlays...",
  downloading: "Downloading result...",
  complete: "Done!",
  error: "Something went wrong",
};

const STAGE_PROGRESS: Record<PipelineStage, number> = {
  idle: 0,
  preparing: 10,
  uploading: 30,
  processing: 60,
  downloading: 85,
  complete: 100,
  error: 0,
};

/**
 * Converts a base64 data URL to a Blob suitable for upload.
 */
function dataUrlToBlob(dataUrl: string): Blob {
  const [header, data] = dataUrl.split(",");
  const mimeMatch = header.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : "image/jpeg";
  const binary = atob(data);
  const array = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    array[i] = binary.charCodeAt(i);
  }
  return new Blob([array], { type: mime });
}

/**
 * Build a FormData payload from the photo and assignments.
 * The API expects:
 *   - "photo": the image file
 *   - "faces": JSON string of FaceDetection[]
 *   - "assignments": JSON string of serialized assignments
 */
function buildFormData(
  photoBase64: string,
  faces: FaceDetection[],
  assignments: FaceAssignment[]
): FormData {
  const formData = new FormData();

  // Convert base64 photo to Blob
  const photoBlob = dataUrlToBlob(photoBase64);
  formData.append("photo", photoBlob, "capture.jpg");

  // Serialize face detections
  formData.append("faces", JSON.stringify(faces));

  // Serialize assignments (with just the NFT image URLs, not full objects)
  const serializedAssignments = assignments.map((a) => ({
    faceIndex: a.faceIndex,
    overlayMode: a.overlayMode,
    nftImageUrl: a.nft?.preparedImageUrl || a.nft?.imageUrl || null,
    nftId: a.nft?.id || null,
    nftName: a.nft?.name || null,
  }));
  formData.append("assignments", JSON.stringify(serializedAssignments));

  return formData;
}

export function useRenderPipeline() {
  const [state, setState] = useState<PipelineState>({
    stage: "idle",
    progress: 0,
    message: "",
    result: null,
    error: null,
  });

  const abortControllerRef = useRef<AbortController | null>(null);

  const setStage = useCallback((stage: PipelineStage, extra?: Partial<PipelineState>) => {
    setState((prev) => ({
      ...prev,
      stage,
      progress: STAGE_PROGRESS[stage],
      message: STAGE_MESSAGES[stage],
      ...extra,
    }));
  }, []);

  /**
   * Start the render pipeline.
   * Returns the RenderResponse on success, or null on failure.
   */
  const startRender = useCallback(
    async (
      photoBase64: string,
      faces: FaceDetection[],
      assignments: FaceAssignment[]
    ): Promise<RenderResponse | null> => {
      // Cancel any in-flight request
      abortControllerRef.current?.abort();
      const abortController = new AbortController();
      abortControllerRef.current = abortController;

      try {
        // Stage 1: Prepare
        setStage("preparing");
        const formData = buildFormData(photoBase64, faces, assignments);

        // Stage 2: Upload
        setStage("uploading");

        const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";
        const response = await fetch(`${apiBaseUrl}/render`, {
          method: "POST",
          body: formData,
          signal: abortController.signal,
        });

        if (!response.ok) {
          const errorBody = await response.text().catch(() => "Unknown error");

          if (response.status === 429) {
            throw new Error("Daily render limit reached. Upgrade to Premium for unlimited renders.");
          }
          if (response.status === 413) {
            throw new Error("Image too large. Try a lower resolution.");
          }
          throw new Error(`Render failed (${response.status}): ${errorBody}`);
        }

        // Stage 3: Processing (the server is compositing)
        setStage("processing");

        // Start polling or streaming progress if supported
        // For now, simulate progress while waiting for the response body
        const progressInterval = setInterval(() => {
          setState((prev) => {
            if (prev.stage === "processing" && prev.progress < 80) {
              return { ...prev, progress: prev.progress + 2 };
            }
            return prev;
          });
        }, 500);

        const result: RenderResponse = await response.json();
        clearInterval(progressInterval);

        // Stage 4: Downloading the rendered image (pre-cache it)
        setStage("downloading");

        // Pre-load the result image into the browser cache
        await new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => resolve();
          img.onerror = () => resolve(); // Don't fail if pre-cache fails
          img.src = result.imageUrl;
        });

        // Stage 5: Complete
        setStage("complete", { result });

        return result;
      } catch (err) {
        if (abortController.signal.aborted) {
          setStage("idle");
          return null;
        }

        const message = err instanceof Error ? err.message : "An unexpected error occurred";
        setStage("error", { error: message });
        return null;
      }
    },
    [setStage]
  );

  /**
   * Cancel an in-flight render request.
   */
  const cancelRender = useCallback(() => {
    abortControllerRef.current?.abort();
    setStage("idle", { result: null, error: null });
  }, [setStage]);

  /**
   * Reset the pipeline to idle (e.g., to start a new photo session).
   */
  const reset = useCallback(() => {
    abortControllerRef.current?.abort();
    setState({
      stage: "idle",
      progress: 0,
      message: "",
      result: null,
      error: null,
    });
  }, []);

  /**
   * Retry the last failed render.
   * Requires caller to pass the same parameters again.
   */
  const retry = useCallback(
    (
      photoBase64: string,
      faces: FaceDetection[],
      assignments: FaceAssignment[]
    ) => {
      return startRender(photoBase64, faces, assignments);
    },
    [startRender]
  );

  return {
    ...state,
    startRender,
    cancelRender,
    reset,
    retry,
    isActive: state.stage !== "idle" && state.stage !== "complete" && state.stage !== "error",
  };
}
```

- [ ] **Step 2: Verify the hook compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors. Note: the `Image` constructor used inside the hook refers to the browser's native `Image` (i.e., `HTMLImageElement`), not Next.js `Image`. This is intentional for pre-caching.

- [ ] **Step 3: Commit**

```bash
git add src/hooks/use-render-pipeline.ts
git commit -m "feat: add render pipeline hook for full capture-to-result flow"
```

---

### Task 7: Create the Render Progress Component

**Files:**
- Create: `src/components/pipeline/render-progress.tsx`

Displays a visual progress indicator while the server is rendering. Shows the current stage, a progress bar, an estimated time message, and a cancel button.

- [ ] **Step 1: Create the render progress component**

Create `src/components/pipeline/render-progress.tsx`:
```tsx
"use client";

import { Button } from "@/components/ui/button";
import type { PipelineStage } from "@/hooks/use-render-pipeline";

interface RenderProgressProps {
  stage: PipelineStage;
  progress: number;
  message: string;
  onCancel: () => void;
}

const STAGE_ICONS: Partial<Record<PipelineStage, React.ReactNode>> = {
  preparing: <GearIcon className="h-8 w-8 animate-spin text-primary" />,
  uploading: <UploadIcon className="h-8 w-8 animate-bounce text-primary" />,
  processing: <SparklesIcon className="h-8 w-8 animate-pulse text-primary" />,
  downloading: <DownloadIcon className="h-8 w-8 animate-bounce text-primary" />,
};

const STAGE_TIPS: Partial<Record<PipelineStage, string>> = {
  preparing: "Packaging your photo and NFT selections...",
  uploading: "Sending to the rendering server...",
  processing: "Our AI is compositing your NFTs onto the detected faces. This usually takes 5-15 seconds.",
  downloading: "Almost there! Fetching your rendered image...",
};

export function RenderProgress({
  stage,
  progress,
  message,
  onCancel,
}: RenderProgressProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-6 p-8">
      {/* Stage icon */}
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-card">
        {STAGE_ICONS[stage] ?? <GearIcon className="h-8 w-8 animate-spin text-primary" />}
      </div>

      {/* Stage message */}
      <div className="text-center">
        <p className="text-base font-semibold">{message}</p>
        <p className="mt-1 max-w-xs text-xs text-muted-foreground">
          {STAGE_TIPS[stage] ?? ""}
        </p>
      </div>

      {/* Progress bar */}
      <div className="w-full max-w-xs">
        <div className="h-2 overflow-hidden rounded-full bg-card">
          <div
            className="h-full rounded-full bg-primary transition-all duration-500 ease-out"
            style={{ width: `${Math.min(progress, 100)}%` }}
          />
        </div>
        <p className="mt-1.5 text-center text-xs text-muted-foreground">
          {Math.round(progress)}%
        </p>
      </div>

      {/* Cancel button */}
      <Button variant="ghost" size="sm" onClick={onCancel} className="text-muted-foreground">
        Cancel
      </Button>
    </div>
  );
}

// --- Inline icons ---

function GearIcon({ className }: { className?: string }) {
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
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function UploadIcon({ className }: { className?: string }) {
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
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

function SparklesIcon({ className }: { className?: string }) {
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
      <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
      <path d="M5 3v4" />
      <path d="M19 17v4" />
      <path d="M3 5h4" />
      <path d="M17 19h4" />
    </svg>
  );
}

function DownloadIcon({ className }: { className?: string }) {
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
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}
```

- [ ] **Step 2: Verify the component compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/pipeline/render-progress.tsx
git commit -m "feat: add render progress component with stage-aware UI"
```

---

### Task 8: Create the Result View Component

**Files:**
- Create: `src/components/pipeline/result-view.tsx`

Displays the final rendered image with download, share, and post-to-gallery options. Uses the Web Share API where available and falls back to direct download otherwise.

- [ ] **Step 1: Create the result view component**

Create `src/components/pipeline/result-view.tsx`:
```tsx
"use client";

import { useState, useCallback } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import type { RenderResponse } from "@/types";

interface ResultViewProps {
  result: RenderResponse;
  onNewPhoto: () => void;
  onPostToGallery?: () => void;
}

export function ResultView({ result, onNewPhoto, onPostToGallery }: ResultViewProps) {
  const [sharing, setSharing] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const canShare = typeof navigator !== "undefined" && !!navigator.share;

  /**
   * Download the rendered image to the device.
   */
  const handleDownload = useCallback(async () => {
    setDownloading(true);
    try {
      const response = await fetch(result.imageUrl);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `nft-face-filter-${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Image downloaded!");
    } catch {
      toast.error("Failed to download image. Try again.");
    } finally {
      setDownloading(false);
    }
  }, [result.imageUrl]);

  /**
   * Share via Web Share API (native share sheet on mobile).
   */
  const handleShare = useCallback(async () => {
    setSharing(true);
    try {
      const response = await fetch(result.imageUrl);
      const blob = await response.blob();
      const file = new File([blob], "nft-face-filter.png", { type: blob.type });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: "NFT Face Filter",
          text: "Check out my NFT face filter photo!",
          files: [file],
        });
        toast.success("Shared!");
      } else {
        // Fallback: share URL only
        await navigator.share({
          title: "NFT Face Filter",
          text: "Check out my NFT face filter photo!",
          url: result.imageUrl,
        });
        toast.success("Shared!");
      }
    } catch (err) {
      // User cancelled the share — not an error
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }
      toast.error("Failed to share. Try downloading instead.");
    } finally {
      setSharing(false);
    }
  }, [result.imageUrl]);

  /**
   * Share to Twitter/X with pre-filled text.
   */
  const handleShareToX = useCallback(() => {
    const text = encodeURIComponent("Check out my NFT face filter photo! Made with @nftfacefilter");
    const url = encodeURIComponent(result.imageUrl);
    window.open(
      `https://twitter.com/intent/tweet?text=${text}&url=${url}`,
      "_blank",
      "noopener,noreferrer"
    );
  }, [result.imageUrl]);

  /**
   * Share to Telegram.
   */
  const handleShareToTelegram = useCallback(() => {
    const url = encodeURIComponent(result.imageUrl);
    const text = encodeURIComponent("Check out my NFT face filter photo!");
    window.open(
      `https://t.me/share/url?url=${url}&text=${text}`,
      "_blank",
      "noopener,noreferrer"
    );
  }, [result.imageUrl]);

  /**
   * Copy image URL to clipboard.
   */
  const handleCopyLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(result.imageUrl);
      toast.success("Link copied to clipboard!");
    } catch {
      toast.error("Failed to copy link.");
    }
  }, [result.imageUrl]);

  return (
    <div className="flex flex-col items-center gap-4 p-4">
      {/* Result header */}
      <div className="flex items-center gap-2">
        <CheckCircleIcon className="h-5 w-5 text-green-500" />
        <h2 className="text-lg font-bold">Your NFT Photo</h2>
      </div>

      {/* Rendered image */}
      <div className="relative w-full max-w-sm overflow-hidden rounded-2xl border border-border">
        <Image
          src={result.imageUrl}
          alt="Rendered NFT face filter photo"
          width={400}
          height={500}
          className="h-auto w-full"
          priority
        />
      </div>

      {/* Primary actions */}
      <div className="flex w-full max-w-sm gap-3">
        <Button
          onClick={handleDownload}
          disabled={downloading}
          className="flex-1"
        >
          {downloading ? (
            <span className="flex items-center gap-1.5">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
              Saving...
            </span>
          ) : (
            <span className="flex items-center gap-1.5">
              <DownloadIcon className="h-4 w-4" />
              Download
            </span>
          )}
        </Button>

        {canShare && (
          <Button
            variant="outline"
            onClick={handleShare}
            disabled={sharing}
            className="flex-1"
          >
            {sharing ? (
              <span className="flex items-center gap-1.5">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-foreground border-t-transparent" />
                Sharing...
              </span>
            ) : (
              <span className="flex items-center gap-1.5">
                <ShareIcon className="h-4 w-4" />
                Share
              </span>
            )}
          </Button>
        )}
      </div>

      {/* Social share buttons */}
      <div className="flex w-full max-w-sm gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={handleShareToX}
          className="flex-1 text-xs"
        >
          <XLogoIcon className="mr-1 h-3.5 w-3.5" />
          Post to X
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={handleShareToTelegram}
          className="flex-1 text-xs"
        >
          <TelegramIcon className="mr-1 h-3.5 w-3.5" />
          Telegram
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={handleCopyLink}
          className="flex-1 text-xs"
        >
          <LinkIcon className="mr-1 h-3.5 w-3.5" />
          Copy Link
        </Button>
      </div>

      {/* Post to gallery */}
      {onPostToGallery && (
        <Button
          variant="secondary"
          onClick={onPostToGallery}
          className="w-full max-w-sm"
        >
          <GalleryIcon className="mr-2 h-4 w-4" />
          Post to Gallery
        </Button>
      )}

      {/* New photo button */}
      <Button
        variant="ghost"
        onClick={onNewPhoto}
        className="w-full max-w-sm text-muted-foreground"
      >
        Take Another Photo
      </Button>
    </div>
  );
}

// --- Inline icons ---

function CheckCircleIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  );
}

function DownloadIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function ShareIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
    </svg>
  );
}

function XLogoIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function TelegramIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.479.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
    </svg>
  );
}

function LinkIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}

function GalleryIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
      <circle cx="9" cy="9" r="2" />
      <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
    </svg>
  );
}
```

- [ ] **Step 2: Verify the component compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/pipeline/result-view.tsx
git commit -m "feat: add result view with download, share, and social posting options"
```

---

### Task 9: Update Types with Render Pipeline Additions

**Files:**
- Modify: `src/types/index.ts`

Extend the shared types to support the full pipeline: add `FaceBoundingBoxAdjustment` for manual face box adjustment, and ensure `RenderRequest` / `RenderResponse` cover all fields needed by the pipeline.

- [ ] **Step 1: Update the shared types file**

Open `src/types/index.ts` and append the following types after the existing ones:

```ts
// --- Add the following to the end of src/types/index.ts ---

/**
 * Adjustment applied by the user to a face bounding box.
 * Values are pixel deltas from the detected position.
 */
export interface FaceBoundingBoxAdjustment {
  faceIndex: number;
  dx: number;      // horizontal offset
  dy: number;      // vertical offset
  dWidth: number;  // width delta
  dHeight: number; // height delta
}

/**
 * Serialized assignment sent to the render API.
 * Contains only the data the server needs (no full NftItem objects).
 */
export interface SerializedAssignment {
  faceIndex: number;
  overlayMode: OverlayMode;
  nftImageUrl: string | null;
  nftId: string | null;
  nftName: string | null;
}

/**
 * Full render request payload (used internally; sent as FormData).
 */
export interface RenderRequest {
  photoBase64: string;
  faces: FaceDetection[];
  assignments: FaceAssignment[];
  adjustments?: FaceBoundingBoxAdjustment[];
}

/**
 * Response from the render endpoint.
 */
export interface RenderResponse {
  imageUrl: string;
  thumbnailUrl: string;
  renderTimeMs?: number;
  watermarked?: boolean;
}

/**
 * Camera page flow state.
 */
export type CameraFlowStep =
  | "camera"       // Live camera view
  | "review"       // Photo captured, face detection running
  | "assignment"   // Assigning NFTs to faces
  | "rendering"    // Server is processing
  | "result";      // Final image displayed
```

Also update the existing `RenderRequest` and `RenderResponse` interfaces: since they were already defined earlier in the file, remove the original definitions and keep only the new, expanded ones above. The original definitions are:

```ts
export interface RenderRequest {
  photoBase64: string;
  faces: FaceDetection[];
  assignments: FaceAssignment[];
}

export interface RenderResponse {
  imageUrl: string;
  thumbnailUrl: string;
}
```

Replace them with the expanded versions shown above.

- [ ] **Step 2: Verify types compile**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/types/index.ts
git commit -m "feat: extend shared types with pipeline, adjustment, and flow types"
```

---

### Task 10: Update the Zustand Store for Pipeline State

**Files:**
- Modify: `src/stores/app-store.ts`

Add pipeline-related state to the Zustand store: the current flow step, detected faces, bounding box adjustments, and render result.

- [ ] **Step 1: Update the app store**

Replace the entire contents of `src/stores/app-store.ts`:

```ts
import { create } from "zustand";
import type {
  Chain,
  OverlayMode,
  NftItem,
  FaceAssignment,
  FaceDetection,
  FaceBoundingBoxAdjustment,
  RenderResponse,
  CameraFlowStep,
} from "@/types";

interface AppState {
  // --- Connected wallets ---
  connectedWallets: { chain: Chain; address: string }[];
  addWallet: (chain: Chain, address: string) => void;
  removeWallet: (address: string) => void;

  // --- NFT collection ---
  nfts: NftItem[];
  setNfts: (nfts: NftItem[]) => void;
  addNfts: (nfts: NftItem[]) => void;
  nftsLoading: boolean;
  setNftsLoading: (loading: boolean) => void;

  // --- Camera & photo ---
  capturedPhoto: string | null;
  setCapturedPhoto: (photo: string | null) => void;

  // --- Face detection ---
  detectedFaces: FaceDetection[];
  setDetectedFaces: (faces: FaceDetection[]) => void;

  // --- Face assignments ---
  faceAssignments: FaceAssignment[];
  setFaceAssignments: (assignments: FaceAssignment[]) => void;
  updateFaceAssignment: (faceIndex: number, update: Partial<FaceAssignment>) => void;

  // --- Bounding box adjustments ---
  boundingBoxAdjustments: FaceBoundingBoxAdjustment[];
  setBoundingBoxAdjustments: (adjustments: FaceBoundingBoxAdjustment[]) => void;
  updateBoundingBoxAdjustment: (faceIndex: number, update: Partial<FaceBoundingBoxAdjustment>) => void;

  // --- Pipeline / flow ---
  flowStep: CameraFlowStep;
  setFlowStep: (step: CameraFlowStep) => void;
  renderResult: RenderResponse | null;
  setRenderResult: (result: RenderResponse | null) => void;

  // --- UI state ---
  activeTab: "camera" | "collection" | "gallery" | "profile";
  setActiveTab: (tab: AppState["activeTab"]) => void;

  // --- Reset session ---
  resetSession: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  // --- Connected wallets ---
  connectedWallets: [],
  addWallet: (chain, address) =>
    set((s) => ({
      connectedWallets: [...s.connectedWallets, { chain, address }],
    })),
  removeWallet: (address) =>
    set((s) => ({
      connectedWallets: s.connectedWallets.filter((w) => w.address !== address),
    })),

  // --- NFT collection ---
  nfts: [],
  setNfts: (nfts) => set({ nfts }),
  addNfts: (nfts) => set((s) => ({ nfts: [...s.nfts, ...nfts] })),
  nftsLoading: false,
  setNftsLoading: (nftsLoading) => set({ nftsLoading }),

  // --- Camera & photo ---
  capturedPhoto: null,
  setCapturedPhoto: (capturedPhoto) => set({ capturedPhoto }),

  // --- Face detection ---
  detectedFaces: [],
  setDetectedFaces: (detectedFaces) => set({ detectedFaces }),

  // --- Face assignments ---
  faceAssignments: [],
  setFaceAssignments: (faceAssignments) => set({ faceAssignments }),
  updateFaceAssignment: (faceIndex, update) =>
    set((s) => ({
      faceAssignments: s.faceAssignments.map((a) =>
        a.faceIndex === faceIndex ? { ...a, ...update } : a
      ),
    })),

  // --- Bounding box adjustments ---
  boundingBoxAdjustments: [],
  setBoundingBoxAdjustments: (boundingBoxAdjustments) => set({ boundingBoxAdjustments }),
  updateBoundingBoxAdjustment: (faceIndex, update) =>
    set((s) => ({
      boundingBoxAdjustments: s.boundingBoxAdjustments.map((a) =>
        a.faceIndex === faceIndex ? { ...a, ...update } : a
      ),
    })),

  // --- Pipeline / flow ---
  flowStep: "camera",
  setFlowStep: (flowStep) => set({ flowStep }),
  renderResult: null,
  setRenderResult: (renderResult) => set({ renderResult }),

  // --- UI state ---
  activeTab: "camera",
  setActiveTab: (activeTab) => set({ activeTab }),

  // --- Reset session ---
  resetSession: () =>
    set({
      capturedPhoto: null,
      detectedFaces: [],
      faceAssignments: [],
      boundingBoxAdjustments: [],
      flowStep: "camera",
      renderResult: null,
    }),
}));
```

- [ ] **Step 2: Verify the store compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/stores/app-store.ts
git commit -m "feat: extend Zustand store with pipeline state, face adjustments, and flow step"
```

---

### Task 11: Integrate Everything into the Camera Page

**Files:**
- Modify: `src/app/camera/page.tsx`

Update the camera page to manage the full flow: camera -> review -> assignment -> rendering -> result. It composes the camera view (Plan 3 hooks), the assignment panel, render progress, and result view into a single flow controlled by the `flowStep` state.

- [ ] **Step 1: Update the camera page**

Replace `src/app/camera/page.tsx`:

```tsx
"use client";

import { useCallback, useEffect } from "react";
import { useAppStore } from "@/stores/app-store";
import { AssignmentPanel } from "@/components/assignment/assignment-panel";
import { RenderProgress } from "@/components/pipeline/render-progress";
import { ResultView } from "@/components/pipeline/result-view";
import { useRenderPipeline } from "@/hooks/use-render-pipeline";
import { Button } from "@/components/ui/button";
import type { FaceAssignment, FaceDetection } from "@/types";

/**
 * Camera page — orchestrates the full flow:
 *   camera -> review -> assignment -> rendering -> result
 *
 * The camera capture and face detection steps rely on hooks
 * from Plan 3 (use-camera, use-face-detection). Until Plan 3
 * is implemented, stub controls are shown for testing the
 * assignment and pipeline flow.
 */
export default function CameraPage() {
  const flowStep = useAppStore((s) => s.flowStep);
  const setFlowStep = useAppStore((s) => s.setFlowStep);
  const capturedPhoto = useAppStore((s) => s.capturedPhoto);
  const setCapturedPhoto = useAppStore((s) => s.setCapturedPhoto);
  const detectedFaces = useAppStore((s) => s.detectedFaces);
  const setDetectedFaces = useAppStore((s) => s.setDetectedFaces);
  const faceAssignments = useAppStore((s) => s.faceAssignments);
  const renderResult = useAppStore((s) => s.renderResult);
  const setRenderResult = useAppStore((s) => s.setRenderResult);
  const resetSession = useAppStore((s) => s.resetSession);

  const pipeline = useRenderPipeline();

  // Sync pipeline result to store when complete
  useEffect(() => {
    if (pipeline.stage === "complete" && pipeline.result) {
      setRenderResult(pipeline.result);
      setFlowStep("result");
    }
  }, [pipeline.stage, pipeline.result, setRenderResult, setFlowStep]);

  // Sync pipeline error — stay on rendering step but show error
  useEffect(() => {
    if (pipeline.stage === "error") {
      // Stay on rendering step; RenderProgress will show error state
      // or we could go back to assignment
    }
  }, [pipeline.stage]);

  // --- Handlers ---

  const handleRetake = useCallback(() => {
    pipeline.reset();
    resetSession();
  }, [pipeline, resetSession]);

  const handleConfirmAssignments = useCallback(
    async (assignments: FaceAssignment[]) => {
      if (!capturedPhoto) return;

      setFlowStep("rendering");
      await pipeline.startRender(capturedPhoto, detectedFaces, assignments);
    },
    [capturedPhoto, detectedFaces, setFlowStep, pipeline]
  );

  const handleRetry = useCallback(() => {
    if (!capturedPhoto) return;
    pipeline.retry(capturedPhoto, detectedFaces, faceAssignments);
  }, [capturedPhoto, detectedFaces, faceAssignments, pipeline]);

  const handleNewPhoto = useCallback(() => {
    pipeline.reset();
    resetSession();
  }, [pipeline, resetSession]);

  /**
   * STUB: Simulate capturing a photo and detecting faces.
   * This will be replaced by real camera + face detection hooks (Plan 3).
   */
  const handleStubCapture = useCallback(() => {
    // Create a stub photo (solid color canvas as base64)
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 480;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      // Gradient background to simulate a photo
      const gradient = ctx.createLinearGradient(0, 0, 640, 480);
      gradient.addColorStop(0, "#1a1a2e");
      gradient.addColorStop(1, "#16213e");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 640, 480);

      // Draw some circles to represent faces
      ctx.fillStyle = "rgba(255, 220, 180, 0.3)";
      ctx.beginPath();
      ctx.arc(200, 220, 60, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(440, 220, 60, 0, Math.PI * 2);
      ctx.fill();
    }

    const photoBase64 = canvas.toDataURL("image/jpeg", 0.9);
    setCapturedPhoto(photoBase64);

    // Stub detected faces (2 faces, left and right)
    const stubFaces: FaceDetection[] = [
      { index: 0, x: 140, y: 160, width: 120, height: 120, label: "Left" },
      { index: 1, x: 380, y: 160, width: 120, height: 120, label: "Right" },
    ];
    setDetectedFaces(stubFaces);
    setFlowStep("assignment");
  }, [setCapturedPhoto, setDetectedFaces, setFlowStep]);

  /**
   * STUB: Simulate single face capture.
   */
  const handleStubCaptureSingle = useCallback(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 480;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const gradient = ctx.createLinearGradient(0, 0, 640, 480);
      gradient.addColorStop(0, "#2d1b69");
      gradient.addColorStop(1, "#11998e");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 640, 480);
      ctx.fillStyle = "rgba(255, 220, 180, 0.3)";
      ctx.beginPath();
      ctx.arc(320, 220, 70, 0, Math.PI * 2);
      ctx.fill();
    }

    setCapturedPhoto(canvas.toDataURL("image/jpeg", 0.9));
    setDetectedFaces([
      { index: 0, x: 250, y: 150, width: 140, height: 140, label: "Face" },
    ]);
    setFlowStep("assignment");
  }, [setCapturedPhoto, setDetectedFaces, setFlowStep]);

  /**
   * STUB: Simulate 4-face group capture.
   */
  const handleStubCaptureGroup = useCallback(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 480;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const gradient = ctx.createLinearGradient(0, 0, 640, 480);
      gradient.addColorStop(0, "#0f3443");
      gradient.addColorStop(1, "#34e89e");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 640, 480);
      const positions = [
        [180, 150],
        [460, 150],
        [180, 330],
        [460, 330],
      ];
      ctx.fillStyle = "rgba(255, 220, 180, 0.3)";
      for (const [px, py] of positions) {
        ctx.beginPath();
        ctx.arc(px, py, 50, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    setCapturedPhoto(canvas.toDataURL("image/jpeg", 0.9));
    setDetectedFaces([
      { index: 0, x: 130, y: 100, width: 100, height: 100, label: "TL" },
      { index: 1, x: 410, y: 100, width: 100, height: 100, label: "TR" },
      { index: 2, x: 130, y: 280, width: 100, height: 100, label: "BL" },
      { index: 3, x: 410, y: 280, width: 100, height: 100, label: "BR" },
    ]);
    setFlowStep("assignment");
  }, [setCapturedPhoto, setDetectedFaces, setFlowStep]);

  // --- Render by flow step ---

  if (flowStep === "camera" || flowStep === "review") {
    return (
      <div className="flex min-h-[calc(100vh-7.5rem)] flex-col items-center justify-center gap-6 p-4">
        {/* Placeholder for real camera view (Plan 3) */}
        <div className="flex h-64 w-full max-w-sm items-center justify-center rounded-2xl border border-dashed border-border bg-card">
          <div className="text-center">
            <CameraIcon className="mx-auto h-10 w-10 text-muted-foreground" />
            <p className="mt-2 text-sm text-muted-foreground">
              Camera view (Plan 3)
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Use stubs below to test the pipeline
            </p>
          </div>
        </div>

        {/* Stub capture buttons for testing */}
        <div className="flex flex-col gap-2 w-full max-w-sm">
          <p className="text-xs font-medium text-muted-foreground text-center">
            Test Captures (stubs until Plan 3)
          </p>
          <Button onClick={handleStubCaptureSingle} variant="outline" className="w-full">
            Capture 1 Face (single)
          </Button>
          <Button onClick={handleStubCapture} variant="outline" className="w-full">
            Capture 2 Faces (left/right)
          </Button>
          <Button onClick={handleStubCaptureGroup} variant="outline" className="w-full">
            Capture 4 Faces (grid)
          </Button>
        </div>
      </div>
    );
  }

  if (flowStep === "assignment" && capturedPhoto) {
    return (
      <div className="min-h-[calc(100vh-7.5rem)]">
        <AssignmentPanel
          photoSrc={capturedPhoto}
          faces={detectedFaces}
          onConfirm={handleConfirmAssignments}
          onRetake={handleRetake}
        />
      </div>
    );
  }

  if (flowStep === "rendering") {
    return (
      <div className="flex min-h-[calc(100vh-7.5rem)] items-center justify-center">
        {pipeline.stage === "error" ? (
          <div className="flex flex-col items-center gap-4 p-8">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-red-500/10">
              <ErrorIcon className="h-8 w-8 text-red-500" />
            </div>
            <div className="text-center">
              <p className="text-base font-semibold">Render Failed</p>
              <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                {pipeline.error}
              </p>
            </div>
            <div className="flex gap-3">
              <Button variant="outline" onClick={handleRetake}>
                Retake Photo
              </Button>
              <Button onClick={handleRetry}>
                Retry
              </Button>
            </div>
          </div>
        ) : (
          <RenderProgress
            stage={pipeline.stage}
            progress={pipeline.progress}
            message={pipeline.message}
            onCancel={() => {
              pipeline.cancelRender();
              setFlowStep("assignment");
            }}
          />
        )}
      </div>
    );
  }

  if (flowStep === "result" && renderResult) {
    return (
      <div className="min-h-[calc(100vh-7.5rem)]">
        <ResultView
          result={renderResult}
          onNewPhoto={handleNewPhoto}
          onPostToGallery={() => {
            // Gallery posting will be implemented in Plan 7
            // For now, just show a toast
            if (typeof window !== "undefined") {
              import("sonner").then(({ toast }) => {
                toast.info("Gallery posting coming in Plan 7!");
              });
            }
          }}
        />
      </div>
    );
  }

  // Fallback: go back to camera
  return (
    <div className="flex min-h-[calc(100vh-7.5rem)] items-center justify-center">
      <Button onClick={handleNewPhoto}>Start Over</Button>
    </div>
  );
}

// --- Inline icons ---

function CameraIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
      <circle cx="12" cy="13" r="3" />
    </svg>
  );
}

function ErrorIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}
```

- [ ] **Step 2: Verify the page compiles**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Manual smoke test**

Run:
```bash
npm run dev
```

Navigate to `/camera`. Expected:
1. Camera placeholder shown with three stub capture buttons.
2. Clicking "Capture 2 Faces" transitions to the assignment panel.
3. Assignment panel shows a minimap with the stub photo and two face slots (Left / Right).
4. Since no NFTs are loaded, slots show "Add NFT" placeholders.
5. The "Retake" button returns to the camera step.

- [ ] **Step 4: Commit**

```bash
git add src/app/camera/page.tsx
git commit -m "feat: integrate assignment panel and render pipeline into camera page"
```

---

### Task 12: Full Build Verification & Cleanup

**Files:** None (verification only)

- [ ] **Step 1: Run type check**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors across all new and modified files.

- [ ] **Step 2: Run linter**

Run:
```bash
npm run lint
```

Expected: No lint errors (warnings acceptable).

- [ ] **Step 3: Run production build**

Run:
```bash
npm run build
```

Expected: Build succeeds. All pages compile. No runtime import errors.

- [ ] **Step 4: Verify all files exist**

Run:
```bash
ls -la src/components/assignment/
ls -la src/components/pipeline/
ls -la src/hooks/use-render-pipeline.ts
```

Expected:
```
src/components/assignment/
  assignment-panel.tsx
  face-slot.tsx
  layout-detector.ts
  minimap.tsx
  nft-picker-sheet.tsx

src/components/pipeline/
  render-progress.tsx
  result-view.tsx

src/hooks/
  use-render-pipeline.ts
```

- [ ] **Step 5: End-to-end flow walkthrough**

Run dev server and walk through the complete flow:
1. `/camera` -- see camera stub with capture buttons
2. Click "Capture 2 Faces" -- assignment panel appears with minimap and 2 slots
3. Tap a slot -- NFT picker sheet opens (will be empty without Plan 2 NFTs)
4. Close picker, click "Retake" -- returns to camera
5. Click "Capture 4 Faces" -- assignment panel shows grid layout with 4 slots
6. Verify "Randomize", "Swap/Rotate", "Same for all" controls are visible for multi-face
7. Verify "Render" button is disabled until all faces are assigned
8. (With NFTs loaded) Assign NFTs, click Render -- progress screen appears
9. On server response (or error) -- result view or error view appears
10. Download and share buttons function correctly

- [ ] **Step 6: Fix any issues found**

Address any build errors, type errors, or lint issues. Re-run all checks after fixing.

- [ ] **Step 7: Final commit (only if fixes were needed)**

```bash
git add -A
git commit -m "fix: resolve build/lint issues from Plan 6 implementation"
```

Only commit if there were actual fixes. Skip if everything passed clean.
