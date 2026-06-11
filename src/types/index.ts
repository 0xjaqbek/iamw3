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

// --- Camera & Face Detection Types (Plan 3) ---

export type CameraFacing = "user" | "environment";

export type TimerDuration = 0 | 3 | 5 | 10;

export type PhotoResolution = "standard" | "high";

export interface CameraSettings {
  facing: CameraFacing;
  flashEnabled: boolean;
  gridEnabled: boolean;
  timerDuration: TimerDuration;
  resolution: PhotoResolution;
}

export interface FaceBoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DetectedFace {
  index: number;
  boundingBox: FaceBoundingBox;
  area: number;
  label: string;
}

export interface CapturedPhoto {
  dataUrl: string;
  width: number;
  height: number;
  timestamp: number;
}

export interface AdjustableFaceBox {
  faceIndex: number;
  boundingBox: FaceBoundingBox;
  isSelected: boolean;
  label: string;
}

export interface PreparedNftMeta {
  nftId: string;
  preparedImageBase64: string;
}

/**
 * Adjustment applied by the user to a face bounding box.
 * Values are pixel deltas from the detected position.
 */
export interface FaceBoundingBoxAdjustment {
  faceIndex: number;
  dx: number;
  dy: number;
  dWidth: number;
  dHeight: number;
}

/**
 * Serialized assignment sent to the render API.
 */
export interface SerializedAssignment {
  faceIndex: number;
  overlayMode: OverlayMode;
  nftImageUrl: string | null;
  nftId: string | null;
  nftName: string | null;
}

/**
 * Camera page flow state.
 */
export type CameraFlowStep =
  | "camera"
  | "review"
  | "assignment"
  | "rendering"
  | "result";
