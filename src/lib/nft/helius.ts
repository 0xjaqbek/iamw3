import type { NftItem } from "@/types";

interface HeliusFile {
  uri?: string;
  cdn_uri?: string;
  mime?: string;
}

interface HeliusLinks {
  image?: string;
  [key: string]: string | undefined;
}

interface HeliusGrouping {
  group_key: string;
  group_value: string;
  collection_metadata?: {
    name?: string;
  };
}

interface HeliusAsset {
  id: string;
  content?: {
    json_uri?: string;
    files?: HeliusFile[];
    links?: HeliusLinks;
    metadata?: {
      name?: string;
      symbol?: string;
    };
  };
  grouping?: HeliusGrouping[];
}

interface HeliusResponse {
  result: {
    items: HeliusAsset[];
    page: number;
    total: number;
  };
}

function resolveHeliusImage(asset: HeliusAsset): string | null {
  const files = asset.content?.files ?? [];
  for (const f of files) {
    if (f.cdn_uri) return f.cdn_uri;
  }
  const links = asset.content?.links;
  if (links?.image) return links.image;
  return null;
}

function resolveCollectionName(asset: HeliusAsset): string {
  const groupings = asset.grouping ?? [];
  for (const g of groupings) {
    if (g.group_key === "collection") {
      return g.collection_metadata?.name ?? g.group_value;
    }
  }
  return "Unknown Collection";
}

export async function fetchHeliusNfts(
  address: string,
  page = 1
): Promise<{ nfts: NftItem[]; page: number; total: number }> {
  const apiKey = process.env.HELIUS_API_KEY;
  if (!apiKey) {
    throw new Error("HELIUS_API_KEY is not set");
  }

  const url = `https://mainnet.helius-rpc.com/?api-key=${apiKey}`;

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: "helius-nft-fetch",
      method: "getAssetsByOwner",
      params: {
        ownerAddress: address,
        page,
        limit: 100,
        displayOptions: {
          showFungible: false,
          showNativeBalance: false,
        },
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Helius API error: ${response.status} ${response.statusText}`);
  }

  const data: HeliusResponse = await response.json();
  const items = data.result?.items ?? [];
  const total = data.result?.total ?? 0;

  const nfts: NftItem[] = [];

  for (const asset of items) {
    const imageUrl = resolveHeliusImage(asset);
    if (!imageUrl) continue;

    const name = asset.content?.metadata?.name ?? asset.id;
    const collection = resolveCollectionName(asset);

    nfts.push({
      id: `solana:${asset.id}`,
      name,
      collection,
      imageUrl,
      chain: "solana",
      contractAddress: asset.id,
      tokenId: asset.id,
    });
  }

  return { nfts, page, total };
}
