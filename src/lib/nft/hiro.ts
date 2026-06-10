import type { NftItem } from "@/types";

interface HiroInscription {
  id: string;
  number: number;
  address: string;
  content_type: string;
  content_length: number;
  timestamp: number;
  genesis_block_height: number;
  genesis_tx_id: string;
  value: string;
  sat_ordinal: string;
}

interface HiroResponse {
  limit: number;
  offset: number;
  total: number;
  results: HiroInscription[];
}

const HIRO_BASE = "https://api.hiro.so/ordinals/v1";

export async function fetchHiroOrdinals(
  address: string,
  offset = 0
): Promise<{ nfts: NftItem[]; offset: number; total: number }> {
  const params = new URLSearchParams({
    address,
    limit: "60",
    offset: String(offset),
  });

  const headers: HeadersInit = {};
  if (process.env.HIRO_API_KEY) {
    headers["x-api-key"] = process.env.HIRO_API_KEY;
  }

  const response = await fetch(`${HIRO_BASE}/inscriptions?${params.toString()}`, {
    headers,
  });

  if (!response.ok) {
    throw new Error(`Hiro API error: ${response.status} ${response.statusText}`);
  }

  const data: HiroResponse = await response.json();
  const inscriptions = data.results ?? [];
  const total = data.total ?? 0;

  const nfts: NftItem[] = [];

  for (const inscription of inscriptions) {
    if (!inscription.content_type?.startsWith("image/")) continue;

    const imageUrl = `${HIRO_BASE}/inscriptions/${inscription.id}/content`;

    nfts.push({
      id: `bitcoin:${inscription.id}`,
      name: `Inscription #${inscription.number}`,
      collection: "Bitcoin Ordinals",
      imageUrl,
      chain: "bitcoin",
      contractAddress: inscription.genesis_tx_id,
      tokenId: String(inscription.number),
    });
  }

  return { nfts, offset, total };
}
