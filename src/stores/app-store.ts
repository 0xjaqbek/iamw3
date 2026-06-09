import { create } from "zustand";
import type { Chain, OverlayMode, NftItem, FaceAssignment } from "@/types";

interface AppState {
  connectedWallets: { chain: Chain; address: string }[];
  addWallet: (chain: Chain, address: string) => void;
  removeWallet: (address: string) => void;

  nfts: NftItem[];
  setNfts: (nfts: NftItem[]) => void;
  addNfts: (nfts: NftItem[]) => void;
  nftsLoading: boolean;
  setNftsLoading: (loading: boolean) => void;

  faceAssignments: FaceAssignment[];
  setFaceAssignments: (assignments: FaceAssignment[]) => void;
  updateFaceAssignment: (faceIndex: number, update: Partial<FaceAssignment>) => void;

  capturedPhoto: string | null;
  setCapturedPhoto: (photo: string | null) => void;

  activeTab: "camera" | "collection" | "gallery" | "profile";
  setActiveTab: (tab: AppState["activeTab"]) => void;
}

export const useAppStore = create<AppState>((set) => ({
  connectedWallets: [],
  addWallet: (chain, address) =>
    set((s) => ({
      connectedWallets: [...s.connectedWallets, { chain, address }],
    })),
  removeWallet: (address) =>
    set((s) => ({
      connectedWallets: s.connectedWallets.filter((w) => w.address !== address),
    })),

  nfts: [],
  setNfts: (nfts) => set({ nfts }),
  addNfts: (nfts) => set((s) => ({ nfts: [...s.nfts, ...nfts] })),
  nftsLoading: false,
  setNftsLoading: (nftsLoading) => set({ nftsLoading }),

  faceAssignments: [],
  setFaceAssignments: (faceAssignments) => set({ faceAssignments }),
  updateFaceAssignment: (faceIndex, update) =>
    set((s) => ({
      faceAssignments: s.faceAssignments.map((a) =>
        a.faceIndex === faceIndex ? { ...a, ...update } : a
      ),
    })),

  capturedPhoto: null,
  setCapturedPhoto: (capturedPhoto) => set({ capturedPhoto }),

  activeTab: "camera",
  setActiveTab: (activeTab) => set({ activeTab }),
}));
