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

/** Response from the /api/nft/fetch endpoint */
export interface NftFetchResponse {
  nfts: NftItem[];
  hasMore: boolean;
  cursor?: string;
  chain: Chain;
  address: string;
  error?: string;
}

/** Response from the /api/resolve endpoint */
export interface NameResolveResponse {
  name: string;
  nameType: "ens" | "sns" | "ton_dns";
  address: string;
  chain: Chain;
  error?: string;
}

/** Response from the /api/nft/cache-image endpoint */
export interface ImageCacheResponse {
  cachedUrl: string;
  error?: string;
}

/** Filter state for the collection page */
export interface NftFilters {
  chain: Chain | "all";
  collection: string | "all";
  search: string;
}
