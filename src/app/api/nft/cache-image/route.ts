import { NextRequest, NextResponse } from "next/server";
import { cacheNftImage } from "@/lib/blob-cache";

interface RequestBody {
  sourceUrl: string;
  chain: string;
  contractAddress: string;
  tokenId: string;
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (typeof body !== "object" || body === null) {
    return NextResponse.json({ error: "Request body must be an object" }, { status: 400 });
  }

  const { sourceUrl, chain, contractAddress, tokenId } = body as RequestBody;

  if (!sourceUrl || typeof sourceUrl !== "string") {
    return NextResponse.json(
      { error: "Missing or invalid field: sourceUrl (string)" },
      { status: 400 }
    );
  }
  if (!chain || typeof chain !== "string") {
    return NextResponse.json(
      { error: "Missing or invalid field: chain (string)" },
      { status: 400 }
    );
  }
  if (!contractAddress || typeof contractAddress !== "string") {
    return NextResponse.json(
      { error: "Missing or invalid field: contractAddress (string)" },
      { status: 400 }
    );
  }
  if (!tokenId || typeof tokenId !== "string") {
    return NextResponse.json(
      { error: "Missing or invalid field: tokenId (string)" },
      { status: 400 }
    );
  }

  try {
    const cachedUrl = await cacheNftImage(
      sourceUrl,
      chain,
      contractAddress,
      tokenId
    );
    return NextResponse.json({ cachedUrl });
  } catch (err) {
    console.error("[nft/cache-image] cacheNftImage error:", err);
    return NextResponse.json(
      { error: "Failed to cache NFT image" },
      { status: 500 }
    );
  }
}
