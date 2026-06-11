import { createStore, get, set, del, keys, getMany } from "idb-keyval";

// Dedicated IndexedDB store for prepared NFT images
const preparedNftStore = createStore("nft-editor-db", "prepared-nfts");

export interface PreparedNft {
  nftId: string;
  originalImageUrl: string;
  preparedImageBase64: string; // data:image/png;base64,...
  editOperations: EditOperation[];
  createdAt: number;
  updatedAt: number;
}

export interface EditOperation {
  type:
    | "background-removal"
    | "resize"
    | "rotate"
    | "flip"
    | "opacity"
    | "border"
    | "filter"
    | "crop-shape"
    | "accessory"
    | "brightness"
    | "erase";
  params: Record<string, unknown>;
  timestamp: number;
}

/**
 * Save a prepared NFT image to IndexedDB.
 * Key is the NFT id so each NFT has at most one prepared version.
 */
export async function savePreparedNft(
  nftId: string,
  data: Omit<PreparedNft, "nftId">
): Promise<void> {
  const entry: PreparedNft = { nftId, ...data };
  await set(nftId, entry, preparedNftStore);
}

/**
 * Get a single prepared NFT by its id.
 */
export async function getPreparedNft(
  nftId: string
): Promise<PreparedNft | undefined> {
  return get<PreparedNft>(nftId, preparedNftStore);
}

/**
 * Delete a prepared NFT version.
 */
export async function deletePreparedNft(nftId: string): Promise<void> {
  await del(nftId, preparedNftStore);
}

/**
 * Get all NFT ids that have prepared versions.
 */
export async function getPreparedNftIds(): Promise<string[]> {
  const allKeys = await keys(preparedNftStore);
  return allKeys as string[];
}

/**
 * Get all prepared NFTs at once (for bulk badge display).
 */
export async function getAllPreparedNfts(): Promise<PreparedNft[]> {
  const allKeys = await keys(preparedNftStore);
  const values = await getMany<PreparedNft>(allKeys as string[], preparedNftStore);
  return values.filter(Boolean);
}

/**
 * Check if a specific NFT has a prepared version.
 */
export async function hasPreparedVersion(nftId: string): Promise<boolean> {
  const entry = await get(nftId, preparedNftStore);
  return entry !== undefined;
}
