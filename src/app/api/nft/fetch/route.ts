import { NextRequest, NextResponse } from "next/server";
import type { Chain } from "@/types";
import { isNameAddress, detectChainFromAddress, EVM_CHAINS } from "@/lib/wallets";
import { resolveName } from "@/lib/nft/resolve-name";
import { fetchNftsForAddress, fetchAllEvmNfts } from "@/lib/nft";

interface RequestBody {
  address: string;
  chain?: Chain;
  cursor?: string;
  fetchAllEvm?: boolean;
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

  const {
    address: rawAddress,
    chain: rawChain,
    cursor,
    fetchAllEvm = false,
  } = body as RequestBody;

  if (!rawAddress || typeof rawAddress !== "string") {
    return NextResponse.json(
      { error: "Missing or invalid field: address (string)" },
      { status: 400 }
    );
  }

  let address = rawAddress.trim();
  let chain: Chain | null = rawChain ?? null;

  // ── Name resolution ───────────────────────────────────────────────────────
  if (isNameAddress(address)) {
    const resolved = await resolveName(address);
    if (!resolved) {
      return NextResponse.json(
        { error: `Could not resolve name: ${address}` },
        { status: 404 }
      );
    }
    address = resolved.address;
    // Use the chain from the resolved name unless the caller supplied one
    if (!chain) chain = resolved.chain as Chain;
  }

  // ── Chain auto-detection ──────────────────────────────────────────────────
  if (!chain) {
    chain = detectChainFromAddress(address);
    if (!chain) {
      return NextResponse.json(
        { error: "Could not detect chain from address. Please specify chain." },
        { status: 422 }
      );
    }
  }

  // ── fetchAllEvm shortcut ──────────────────────────────────────────────────
  if (fetchAllEvm) {
    // Only valid for EVM addresses
    if (!EVM_CHAINS.includes(chain)) {
      return NextResponse.json(
        { error: "fetchAllEvm is only supported for EVM addresses" },
        { status: 422 }
      );
    }
    try {
      const nfts = await fetchAllEvmNfts(address);
      return NextResponse.json({ address, nfts, hasMore: false });
    } catch (err) {
      console.error("[nft/fetch] fetchAllEvmNfts error:", err);
      return NextResponse.json(
        { error: "Failed to fetch NFTs across EVM chains" },
        { status: 500 }
      );
    }
  }

  // ── Single-chain fetch ────────────────────────────────────────────────────
  try {
    const result = await fetchNftsForAddress(address, chain, cursor);
    return NextResponse.json({
      address,
      chain,
      nfts: result.nfts,
      hasMore: result.hasMore,
      cursor: result.cursor ?? null,
    });
  } catch (err) {
    console.error("[nft/fetch] fetchNftsForAddress error:", err);
    return NextResponse.json(
      { error: "Failed to fetch NFTs" },
      { status: 500 }
    );
  }
}
