import type { NftItem } from "@/types";

const IPFS_GATEWAY = "https://cloudflare-ipfs.com/ipfs/";
const ARWEAVE_GATEWAY = "https://arweave.net/";

// Bare CID patterns: CIDv0 (Qm...) or CIDv1 (bafy..., bafk..., etc.)
const BARE_CID_REGEX = /^(Qm[1-9A-HJ-NP-Za-km-z]{44,}|b[a-z2-7]{58,})$/;

/**
 * Converts IPFS, Arweave, or bare CID URIs to HTTP gateway URLs.
 * Passes through http/https URLs unchanged.
 */
export function resolveIpfsUri(uri: string): string {
  if (!uri) return uri;

  if (uri.startsWith("ipfs://")) {
    const cid = uri.slice(7);
    return `${IPFS_GATEWAY}${cid}`;
  }

  if (uri.startsWith("ar://")) {
    const txId = uri.slice(5);
    return `${ARWEAVE_GATEWAY}${txId}`;
  }

  if (BARE_CID_REGEX.test(uri)) {
    return `${IPFS_GATEWAY}${uri}`;
  }

  return uri;
}

/**
 * Applies resolveIpfsUri to all imageUrls in a list of NftItems.
 */
export function normalizeNftImages(nfts: NftItem[]): NftItem[] {
  return nfts.map((nft) => ({
    ...nft,
    imageUrl: resolveIpfsUri(nft.imageUrl),
  }));
}

/**
 * Deduplicates NFTs by their id field.
 */
export function deduplicateNfts(nfts: NftItem[]): NftItem[] {
  const seen = new Set<string>();
  const result: NftItem[] = [];
  for (const nft of nfts) {
    if (!seen.has(nft.id)) {
      seen.add(nft.id);
      result.push(nft);
    }
  }
  return result;
}

/**
 * Extracts unique collection names from a list of NftItems.
 */
export function getUniqueCollections(nfts: NftItem[]): string[] {
  const collections = new Set<string>();
  for (const nft of nfts) {
    if (nft.collection) {
      collections.add(nft.collection);
    }
  }
  return Array.from(collections);
}
