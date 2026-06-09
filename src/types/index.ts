export type Chain =
  | "ethereum"
  | "polygon"
  | "arbitrum"
  | "optimism"
  | "base"
  | "solana"
  | "bitcoin"
  | "ton";

export type OverlayMode = "full_overlay" | "contoured" | "cutout";

export interface NftItem {
  id: string;
  name: string;
  collection: string;
  imageUrl: string;
  chain: Chain;
  contractAddress: string;
  tokenId: string;
  preparedImageUrl?: string;
}

export interface FaceDetection {
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
}

export interface FaceAssignment {
  faceIndex: number;
  nft: NftItem | null;
  overlayMode: OverlayMode;
}

export interface RenderRequest {
  photoBase64: string;
  faces: FaceDetection[];
  assignments: FaceAssignment[];
}

export interface RenderResponse {
  imageUrl: string;
  thumbnailUrl: string;
}

export interface WalletConnection {
  chain: Chain;
  address: string;
  connected: boolean;
}

export interface UserProfile {
  id: string;
  displayName: string | null;
  avatarUrl: string | null;
  email: string | null;
  isPremium: boolean;
  premiumUntil: Date | null;
}
