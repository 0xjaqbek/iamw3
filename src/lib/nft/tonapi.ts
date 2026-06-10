import type { NftItem } from "@/types";

interface TonPreview {
  resolution: string;
  url: string;
}

interface TonNftMetadata {
  name?: string;
  description?: string;
  image?: string;
}

interface TonCollection {
  address?: string;
  name?: string;
}

interface TonNft {
  address: string;
  index: number;
  owner?: { address: string };
  collection?: TonCollection;
  verified?: boolean;
  metadata?: TonNftMetadata;
  previews?: TonPreview[];
  dns?: string;
  approved_by?: string[];
}

interface TonApiResponse {
  nft_items: TonNft[];
}

function resolveTonImage(nft: TonNft): string | null {
  if (nft.previews && nft.previews.length > 0) {
    // Find highest resolution preview by parsing resolution string (e.g. "1500x1500")
    let best: TonPreview | null = null;
    let bestSize = 0;

    for (const preview of nft.previews) {
      const [w] = (preview.resolution ?? "0x0").split("x").map(Number);
      if (w > bestSize) {
        bestSize = w;
        best = preview;
      }
    }

    if (best?.url) return best.url;
  }

  if (nft.metadata?.image) return nft.metadata.image;
  return null;
}

export async function fetchTonNfts(address: string): Promise<{ nfts: NftItem[] }> {
  const headers: HeadersInit = {
    Accept: "application/json",
  };

  if (process.env.TONAPI_KEY) {
    headers["Authorization"] = `Bearer ${process.env.TONAPI_KEY}`;
  }

  const url = `https://tonapi.io/v2/accounts/${encodeURIComponent(address)}/nfts?limit=100&offset=0&indirect_ownership=false`;

  const response = await fetch(url, { headers });

  if (!response.ok) {
    throw new Error(`TONAPI error: ${response.status} ${response.statusText}`);
  }

  const data: TonApiResponse = await response.json();
  const items = data.nft_items ?? [];

  const nfts: NftItem[] = [];

  for (const item of items) {
    const imageUrl = resolveTonImage(item);
    if (!imageUrl) continue;

    const name = item.metadata?.name ?? item.dns ?? item.address;
    const collection = item.collection?.name ?? item.collection?.address ?? "Unknown Collection";

    nfts.push({
      id: `ton:${item.address}`,
      name,
      collection,
      imageUrl,
      chain: "ton",
      contractAddress: item.collection?.address ?? item.address,
      tokenId: String(item.index),
    });
  }

  return { nfts };
}
