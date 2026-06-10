import { Alchemy, Network } from "alchemy-sdk";
import type { Chain, NftItem } from "@/types";

const CHAIN_TO_NETWORK: Record<string, Network> = {
  ethereum: Network.ETH_MAINNET,
  polygon: Network.MATIC_MAINNET,
  arbitrum: Network.ARB_MAINNET,
  optimism: Network.OPT_MAINNET,
  base: Network.BASE_MAINNET,
};

function getBestImageUrl(nft: {
  image?: {
    cachedUrl?: string;
    pngUrl?: string;
    thumbnailUrl?: string;
    originalUrl?: string;
  };
  raw?: { metadata?: { image?: string } };
}): string | null {
  const img = nft.image;
  if (img?.cachedUrl) return img.cachedUrl;
  if (img?.pngUrl) return img.pngUrl;
  if (img?.thumbnailUrl) return img.thumbnailUrl;
  if (img?.originalUrl) return img.originalUrl;
  const rawImage = nft.raw?.metadata?.image;
  if (rawImage) return rawImage;
  return null;
}

export async function fetchAlchemyNfts(
  address: string,
  chain: Chain,
  pageKey?: string
): Promise<{ nfts: NftItem[]; pageKey: string | undefined }> {
  const network = CHAIN_TO_NETWORK[chain];
  if (!network) {
    throw new Error(`Unsupported EVM chain for Alchemy: ${chain}`);
  }

  const alchemy = new Alchemy({
    apiKey: process.env.ALCHEMY_API_KEY,
    network,
  });

  const response = await alchemy.nft.getNftsForOwner(address, {
    pageKey,
    omitMetadata: false,
  });

  const nfts: NftItem[] = [];

  for (const nft of response.ownedNfts) {
    const imageUrl = getBestImageUrl(nft);
    if (!imageUrl) continue;

    const contractAddress = nft.contract.address;
    const tokenId = nft.tokenId;

    nfts.push({
      id: `${chain}:${contractAddress}:${tokenId}`,
      name: nft.name ?? `#${tokenId}`,
      collection: nft.contract.name ?? nft.contract.address,
      imageUrl,
      chain,
      contractAddress,
      tokenId,
    });
  }

  return {
    nfts,
    pageKey: response.pageKey,
  };
}
