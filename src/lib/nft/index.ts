import type { Chain, NftItem } from "@/types";
import { isEvmChain, EVM_CHAINS } from "@/lib/wallets";
import { fetchAlchemyNfts } from "./alchemy";
import { fetchHeliusNfts } from "./helius";
import { fetchHiroOrdinals } from "./hiro";
import { fetchTonNfts } from "./tonapi";
import { normalizeNftImages, deduplicateNfts } from "./normalize";

export { resolveIpfsUri, normalizeNftImages, deduplicateNfts, getUniqueCollections } from "./normalize";

interface FetchResult {
  nfts: NftItem[];
  hasMore: boolean;
  cursor?: string;
}

/**
 * Fetches NFTs for a given address on a specific chain.
 * Routes to the appropriate fetcher and normalizes results.
 */
export async function fetchNftsForAddress(
  address: string,
  chain: Chain,
  cursor?: string
): Promise<FetchResult> {
  let nfts: NftItem[] = [];
  let hasMore = false;
  let nextCursor: string | undefined;

  if (isEvmChain(chain)) {
    const result = await fetchAlchemyNfts(address, chain, cursor);
    nfts = result.nfts;
    hasMore = result.pageKey !== undefined;
    nextCursor = result.pageKey;
  } else if (chain === "solana") {
    const page = cursor ? parseInt(cursor, 10) : 1;
    const result = await fetchHeliusNfts(address, page);
    nfts = result.nfts;
    const fetched = page * 100;
    hasMore = fetched < result.total;
    nextCursor = hasMore ? String(page + 1) : undefined;
  } else if (chain === "bitcoin") {
    const offset = cursor ? parseInt(cursor, 10) : 0;
    const result = await fetchHiroOrdinals(address, offset);
    nfts = result.nfts;
    hasMore = offset + nfts.length < result.total;
    nextCursor = hasMore ? String(offset + 60) : undefined;
  } else if (chain === "ton") {
    const result = await fetchTonNfts(address);
    nfts = result.nfts;
    hasMore = false;
  } else {
    throw new Error(`Unsupported chain: ${chain}`);
  }

  const normalized = normalizeNftImages(deduplicateNfts(nfts));

  return {
    nfts: normalized,
    hasMore,
    cursor: nextCursor,
  };
}

/**
 * Fetches NFTs from all 5 EVM chains in parallel for a given address.
 */
export async function fetchAllEvmNfts(address: string): Promise<NftItem[]> {
  const results = await Promise.allSettled(
    EVM_CHAINS.map((chain) => fetchAlchemyNfts(address, chain))
  );

  const allNfts: NftItem[] = [];

  for (const result of results) {
    if (result.status === "fulfilled") {
      allNfts.push(...result.value.nfts);
    }
  }

  return normalizeNftImages(deduplicateNfts(allNfts));
}
