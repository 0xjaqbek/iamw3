"use client";

import { create } from "zustand";
import type { NftItem } from "@/types";
import type { EditOperation } from "@/lib/editor/indexeddb";
import type {
  FilterType,
  CropShape,
  AdjustmentParams,
  AccessoryPlacement,
} from "@/lib/editor/canvas-operations";

// ─── Types ───────────────────────────────────────────────────

export type EditorTool =
  | "background-removal"
  | "resize"
  | "rotate"
  | "flip"
  | "opacity"
  | "border"
  | "filters"
  | "crop-shape"
  | "accessories"
  | "brightness"
  | "erase"
  | null;

export interface EditorHistory {
  canvasDataUrl: string;
  operation: EditOperation;
}

export interface EditorState {
  // Current NFT being edited
  nft: NftItem | null;
  setNft: (nft: NftItem | null) => void;

  // Canvas state
  originalImageUrl: string | null;
  currentCanvasDataUrl: string | null;
  setOriginalImageUrl: (url: string) => void;
  setCurrentCanvasDataUrl: (dataUrl: string) => void;

  // Active tool
  activeTool: EditorTool;
  setActiveTool: (tool: EditorTool) => void;

  // Background removal
  bgRemovalLoading: boolean;
  setBgRemovalLoading: (loading: boolean) => void;
  bgRemoved: boolean;
  setBgRemoved: (removed: boolean) => void;

  // Touch-up brush (background removal manual mode)
  touchUpBrushActive: boolean;
  setTouchUpBrushActive: (active: boolean) => void;
  touchUpBrushSize: number;
  setTouchUpBrushSize: (size: number) => void;

  // Resize / Scale
  scale: number;
  setScale: (scale: number) => void;
  maintainAspectRatio: boolean;
  setMaintainAspectRatio: (maintain: boolean) => void;

  // Rotate
  rotation: number;
  setRotation: (degrees: number) => void;

  // Flip
  flippedH: boolean;
  flippedV: boolean;
  toggleFlipH: () => void;
  toggleFlipV: () => void;

  // Opacity
  opacity: number;
  setOpacity: (opacity: number) => void;

  // Border
  borderColor: string;
  borderThickness: number;
  setBorderColor: (color: string) => void;
  setBorderThickness: (thickness: number) => void;

  // Filters (Premium)
  activeFilter: FilterType | null;
  setActiveFilter: (filter: FilterType | null) => void;

  // Crop shape (Premium)
  cropShape: CropShape | null;
  setCropShape: (shape: CropShape | null) => void;
  customCropPath: string | null;
  setCustomCropPath: (path: string | null) => void;

  // Accessories (Premium)
  accessories: AccessoryPlacement[];
  addAccessory: (accessory: AccessoryPlacement) => void;
  removeAccessory: (index: number) => void;
  updateAccessory: (index: number, update: Partial<AccessoryPlacement>) => void;
  clearAccessories: () => void;

  // Brightness/Contrast/Saturation (Premium)
  adjustments: AdjustmentParams;
  setAdjustments: (adjustments: Partial<AdjustmentParams>) => void;

  // Erase brush (Premium)
  eraseBrushActive: boolean;
  setEraseBrushActive: (active: boolean) => void;
  eraseBrushSize: number;
  setEraseBrushSize: (size: number) => void;

  // History (undo/redo)
  history: EditorHistory[];
  historyIndex: number;
  pushHistory: (entry: EditorHistory) => void;
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;

  // Edit operations log
  editOperations: EditOperation[];
  addEditOperation: (op: EditOperation) => void;

  // Saving state
  isSaving: boolean;
  setIsSaving: (saving: boolean) => void;

  // Reset editor to initial state
  resetEditor: () => void;
}

// ─── Initial State Values ────────────────────────────────────

const initialState = {
  nft: null as NftItem | null,
  originalImageUrl: null as string | null,
  currentCanvasDataUrl: null as string | null,
  activeTool: null as EditorTool,
  bgRemovalLoading: false,
  bgRemoved: false,
  touchUpBrushActive: false,
  touchUpBrushSize: 20,
  scale: 1,
  maintainAspectRatio: true,
  rotation: 0,
  flippedH: false,
  flippedV: false,
  opacity: 100,
  borderColor: "#ffffff",
  borderThickness: 0,
  activeFilter: null as FilterType | null,
  cropShape: null as CropShape | null,
  customCropPath: null as string | null,
  accessories: [] as AccessoryPlacement[],
  adjustments: { brightness: 0, contrast: 0, saturation: 0 } as AdjustmentParams,
  eraseBrushActive: false,
  eraseBrushSize: 20,
  history: [] as EditorHistory[],
  historyIndex: -1,
  editOperations: [] as EditOperation[],
  isSaving: false,
};

// ─── Store ───────────────────────────────────────────────────

export const useNftEditorStore = create<EditorState>((set, get) => ({
  ...initialState,

  setNft: (nft) => set({ nft }),
  setOriginalImageUrl: (url) => set({ originalImageUrl: url }),
  setCurrentCanvasDataUrl: (dataUrl) => set({ currentCanvasDataUrl: dataUrl }),
  setActiveTool: (tool) => set({ activeTool: tool }),

  setBgRemovalLoading: (loading) => set({ bgRemovalLoading: loading }),
  setBgRemoved: (removed) => set({ bgRemoved: removed }),

  setTouchUpBrushActive: (active) => set({ touchUpBrushActive: active }),
  setTouchUpBrushSize: (size) => set({ touchUpBrushSize: size }),

  setScale: (scale) => set({ scale }),
  setMaintainAspectRatio: (maintain) => set({ maintainAspectRatio: maintain }),

  setRotation: (degrees) => set({ rotation: degrees }),

  toggleFlipH: () => set((s) => ({ flippedH: !s.flippedH })),
  toggleFlipV: () => set((s) => ({ flippedV: !s.flippedV })),

  setOpacity: (opacity) => set({ opacity }),

  setBorderColor: (color) => set({ borderColor: color }),
  setBorderThickness: (thickness) => set({ borderThickness: thickness }),

  setActiveFilter: (filter) => set({ activeFilter: filter }),

  setCropShape: (shape) => set({ cropShape: shape }),
  setCustomCropPath: (path) => set({ customCropPath: path }),

  addAccessory: (accessory) =>
    set((s) => ({ accessories: [...s.accessories, accessory] })),
  removeAccessory: (index) =>
    set((s) => ({ accessories: s.accessories.filter((_, i) => i !== index) })),
  updateAccessory: (index, update) =>
    set((s) => ({
      accessories: s.accessories.map((a, i) =>
        i === index ? { ...a, ...update } : a
      ),
    })),
  clearAccessories: () => set({ accessories: [] }),

  setAdjustments: (adjustments) =>
    set((s) => ({ adjustments: { ...s.adjustments, ...adjustments } })),

  setEraseBrushActive: (active) => set({ eraseBrushActive: active }),
  setEraseBrushSize: (size) => set({ eraseBrushSize: size }),

  pushHistory: (entry) =>
    set((s) => {
      const newHistory = s.history.slice(0, s.historyIndex + 1);
      newHistory.push(entry);
      if (newHistory.length > 30) newHistory.shift();
      return {
        history: newHistory,
        historyIndex: newHistory.length - 1,
      };
    }),

  undo: () => {
    const state = get();
    if (state.historyIndex > 0) {
      const newIndex = state.historyIndex - 1;
      set({
        historyIndex: newIndex,
        currentCanvasDataUrl: state.history[newIndex].canvasDataUrl,
      });
    } else if (state.historyIndex === 0 && state.originalImageUrl) {
      set({
        historyIndex: -1,
        currentCanvasDataUrl: state.originalImageUrl,
      });
    }
  },

  redo: () => {
    const state = get();
    if (state.historyIndex < state.history.length - 1) {
      const newIndex = state.historyIndex + 1;
      set({
        historyIndex: newIndex,
        currentCanvasDataUrl: state.history[newIndex].canvasDataUrl,
      });
    }
  },

  canUndo: () => {
    const state = get();
    return state.historyIndex >= 0;
  },

  canRedo: () => {
    const state = get();
    return state.historyIndex < state.history.length - 1;
  },

  addEditOperation: (op) =>
    set((s) => ({ editOperations: [...s.editOperations, op] })),

  setIsSaving: (saving) => set({ isSaving: saving }),

  resetEditor: () => set({ ...initialState }),
}));

/**
 * Wrapper hook for the editor store.
 */
export function useNftEditor() {
  return useNftEditorStore();
}
