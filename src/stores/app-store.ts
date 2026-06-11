import { create } from "zustand";
import type {
  Chain,
  NftItem,
  FaceAssignment,
  NftFilters,
  WalletConnection,
  CameraSettings,
  CameraFacing,
  TimerDuration,
  PhotoResolution,
  DetectedFace,
  CapturedPhoto,
  AdjustableFaceBox,
  FaceBoundingBoxAdjustment,
  FaceDetection,
  RenderResponse,
  CameraFlowStep,
} from "@/types";

interface AppState {
  // Connected wallets
  connectedWallets: WalletConnection[];
  addWallet: (chain: Chain, address: string) => void;
  removeWallet: (address: string) => void;
  setWalletConnected: (address: string, connected: boolean) => void;

  // NFT collection
  nfts: NftItem[];
  setNfts: (nfts: NftItem[]) => void;
  addNfts: (nfts: NftItem[]) => void;
  clearNfts: () => void;
  nftsLoading: boolean;
  setNftsLoading: (loading: boolean) => void;
  nftsError: string | null;
  setNftsError: (error: string | null) => void;

  // NFT filters
  filters: NftFilters;
  setFilters: (filters: Partial<NftFilters>) => void;
  resetFilters: () => void;

  // Face assignments (for current photo session)
  faceAssignments: FaceAssignment[];
  setFaceAssignments: (assignments: FaceAssignment[]) => void;
  updateFaceAssignment: (
    faceIndex: number,
    update: Partial<FaceAssignment>
  ) => void;

  // Camera state
  capturedPhoto: string | null;
  setCapturedPhoto: (photo: string | null) => void;

  // Camera settings (Plan 3)
  cameraSettings: CameraSettings;
  setCameraFacing: (facing: CameraFacing) => void;
  toggleFlash: () => void;
  toggleGrid: () => void;
  setTimerDuration: (duration: TimerDuration) => void;
  setResolution: (resolution: PhotoResolution) => void;

  // Live face detection results (Plan 3)
  detectedFaces: DetectedFace[];
  setDetectedFaces: (faces: DetectedFace[]) => void;

  // Captured photo with metadata (Plan 3)
  capturedPhotoData: CapturedPhoto | null;
  setCapturedPhotoData: (photo: CapturedPhoto | null) => void;

  // Adjustable face boxes for post-capture editing (Plan 3)
  adjustableFaceBoxes: AdjustableFaceBox[];
  setAdjustableFaceBoxes: (boxes: AdjustableFaceBox[]) => void;
  updateAdjustableFaceBox: (faceIndex: number, update: Partial<AdjustableFaceBox>) => void;
  selectFaceBox: (faceIndex: number) => void;

  // Countdown timer state (Plan 3)
  countdownActive: boolean;
  countdownRemaining: number;
  setCountdownActive: (active: boolean) => void;
  setCountdownRemaining: (seconds: number) => void;

  // Bounding box adjustments (Plan 6)
  boundingBoxAdjustments: FaceBoundingBoxAdjustment[];
  setBoundingBoxAdjustments: (adjustments: FaceBoundingBoxAdjustment[]) => void;
  updateBoundingBoxAdjustment: (faceIndex: number, update: Partial<FaceBoundingBoxAdjustment>) => void;

  // Pipeline / flow (Plan 6)
  flowStep: CameraFlowStep;
  setFlowStep: (step: CameraFlowStep) => void;
  renderResult: RenderResponse | null;
  setRenderResult: (result: RenderResponse | null) => void;
  resetSession: () => void;

  // Sync prepared images from IndexedDB into the nfts array
  syncPreparedNft: (nftId: string, preparedImageUrl: string) => void;

  // UI state
  activeTab: "camera" | "collection" | "gallery" | "profile";
  setActiveTab: (tab: AppState["activeTab"]) => void;
}

const defaultFilters: NftFilters = {
  chain: "all",
  collection: "all",
  search: "",
};

export const useAppStore = create<AppState>((set) => ({
  // Connected wallets
  connectedWallets: [],
  addWallet: (chain, address) =>
    set((s) => {
      // Prevent duplicate wallets
      if (s.connectedWallets.some((w) => w.address === address)) {
        return s;
      }
      return {
        connectedWallets: [
          ...s.connectedWallets,
          { chain, address, connected: true },
        ],
      };
    }),
  removeWallet: (address) =>
    set((s) => ({
      connectedWallets: s.connectedWallets.filter(
        (w) => w.address !== address
      ),
    })),
  setWalletConnected: (address, connected) =>
    set((s) => ({
      connectedWallets: s.connectedWallets.map((w) =>
        w.address === address ? { ...w, connected } : w
      ),
    })),

  // NFT collection
  nfts: [],
  setNfts: (nfts) => set({ nfts }),
  addNfts: (newNfts) =>
    set((s) => {
      // Deduplicate by id
      const existingIds = new Set(s.nfts.map((n) => n.id));
      const unique = newNfts.filter((n) => !existingIds.has(n.id));
      return { nfts: [...s.nfts, ...unique] };
    }),
  clearNfts: () => set({ nfts: [] }),
  nftsLoading: false,
  setNftsLoading: (nftsLoading) => set({ nftsLoading }),
  nftsError: null,
  setNftsError: (nftsError) => set({ nftsError }),

  // NFT filters
  filters: { ...defaultFilters },
  setFilters: (partial) =>
    set((s) => ({ filters: { ...s.filters, ...partial } })),
  resetFilters: () => set({ filters: { ...defaultFilters } }),

  // Face assignments
  faceAssignments: [],
  setFaceAssignments: (faceAssignments) => set({ faceAssignments }),
  updateFaceAssignment: (faceIndex, update) =>
    set((s) => ({
      faceAssignments: s.faceAssignments.map((a) =>
        a.faceIndex === faceIndex ? { ...a, ...update } : a
      ),
    })),

  // Camera
  capturedPhoto: null,
  setCapturedPhoto: (capturedPhoto) => set({ capturedPhoto }),

  // Camera settings (Plan 3)
  cameraSettings: {
    facing: "user",
    flashEnabled: false,
    gridEnabled: false,
    timerDuration: 0,
    resolution: "standard",
  },
  setCameraFacing: (facing) =>
    set((s) => ({ cameraSettings: { ...s.cameraSettings, facing } })),
  toggleFlash: () =>
    set((s) => ({ cameraSettings: { ...s.cameraSettings, flashEnabled: !s.cameraSettings.flashEnabled } })),
  toggleGrid: () =>
    set((s) => ({ cameraSettings: { ...s.cameraSettings, gridEnabled: !s.cameraSettings.gridEnabled } })),
  setTimerDuration: (timerDuration) =>
    set((s) => ({ cameraSettings: { ...s.cameraSettings, timerDuration } })),
  setResolution: (resolution) =>
    set((s) => ({ cameraSettings: { ...s.cameraSettings, resolution } })),

  // Live face detection results (Plan 3)
  detectedFaces: [],
  setDetectedFaces: (detectedFaces) => set({ detectedFaces }),

  // Captured photo with metadata (Plan 3)
  capturedPhotoData: null,
  setCapturedPhotoData: (capturedPhotoData) => set({ capturedPhotoData }),

  // Adjustable face boxes (Plan 3)
  adjustableFaceBoxes: [],
  setAdjustableFaceBoxes: (adjustableFaceBoxes) => set({ adjustableFaceBoxes }),
  updateAdjustableFaceBox: (faceIndex, update) =>
    set((s) => ({
      adjustableFaceBoxes: s.adjustableFaceBoxes.map((box) =>
        box.faceIndex === faceIndex ? { ...box, ...update } : box
      ),
    })),
  selectFaceBox: (faceIndex) =>
    set((s) => ({
      adjustableFaceBoxes: s.adjustableFaceBoxes.map((box) => ({
        ...box,
        isSelected: box.faceIndex === faceIndex,
      })),
    })),

  // Countdown timer state (Plan 3)
  countdownActive: false,
  countdownRemaining: 0,
  setCountdownActive: (countdownActive) => set({ countdownActive }),
  setCountdownRemaining: (countdownRemaining) => set({ countdownRemaining }),

  // Bounding box adjustments (Plan 6)
  boundingBoxAdjustments: [],
  setBoundingBoxAdjustments: (boundingBoxAdjustments) => set({ boundingBoxAdjustments }),
  updateBoundingBoxAdjustment: (faceIndex, update) =>
    set((s) => ({
      boundingBoxAdjustments: s.boundingBoxAdjustments.map((a) =>
        a.faceIndex === faceIndex ? { ...a, ...update } : a
      ),
    })),

  // Pipeline / flow (Plan 6)
  flowStep: "camera" as CameraFlowStep,
  setFlowStep: (flowStep) => set({ flowStep }),
  renderResult: null as RenderResponse | null,
  setRenderResult: (renderResult) => set({ renderResult }),
  resetSession: () =>
    set({
      capturedPhoto: null,
      detectedFaces: [],
      faceAssignments: [],
      boundingBoxAdjustments: [],
      flowStep: "camera" as CameraFlowStep,
      renderResult: null,
    }),

  // Sync prepared images
  syncPreparedNft: (nftId, preparedImageUrl) =>
    set((s) => ({
      nfts: s.nfts.map((nft) =>
        nft.id === nftId ? { ...nft, preparedImageUrl } : nft
      ),
    })),

  // UI
  activeTab: "camera",
  setActiveTab: (activeTab) => set({ activeTab }),
}));
