import { create } from "zustand";
import type {
  Chain,
  NftItem,
  FaceAssignment,
  NftFilters,
  WalletConnection,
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

  // UI
  activeTab: "camera",
  setActiveTab: (activeTab) => set({ activeTab }),
}));
