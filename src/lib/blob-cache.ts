import { head, put, BlobNotFoundError } from "@vercel/blob";

// ── Path helpers ─────────────────────────────────────────────────────────────

/**
 * Returns the canonical Vercel Blob pathname for a cached NFT image.
 */
export function getNftBlobPath(
  chain: string,
  contractAddress: string,
  tokenId: string
): string {
  return `nft-cache/${chain}/${contractAddress}/${tokenId}.png`;
}

// ── Cache read ────────────────────────────────────────────────────────────────

/**
 * Returns the cached blob URL for an NFT image, or null if it is not yet
 * cached.  Uses head() to avoid downloading the full payload.
 */
export async function getCachedNftImage(
  chain: string,
  contractAddress: string,
  tokenId: string
): Promise<string | null> {
  const pathname = getNftBlobPath(chain, contractAddress, tokenId);
  try {
    const result = await head(pathname);
    return result.url;
  } catch (err) {
    if (err instanceof BlobNotFoundError) return null;
    // Any other error (network, auth) — treat as cache miss
    return null;
  }
}

// ── Cache write ───────────────────────────────────────────────────────────────

/**
 * Downloads an NFT image from `sourceUrl` and stores it in Vercel Blob under
 * the canonical path.  Returns the resulting blob URL.
 */
export async function cacheNftImage(
  sourceUrl: string,
  chain: string,
  contractAddress: string,
  tokenId: string
): Promise<string> {
  const pathname = getNftBlobPath(chain, contractAddress, tokenId);

  const imageRes = await fetch(sourceUrl);
  if (!imageRes.ok) {
    throw new Error(
      `Failed to fetch source image (${imageRes.status}): ${sourceUrl}`
    );
  }

  const contentType =
    imageRes.headers.get("content-type") ?? "image/png";
  const body = imageRes.body;
  if (!body) throw new Error("Source image response had no body");

  const result = await put(pathname, body, {
    access: "public",
    contentType,
    addRandomSuffix: false,
  });

  return result.url;
}
