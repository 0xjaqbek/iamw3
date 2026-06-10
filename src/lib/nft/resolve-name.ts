import { createPublicClient, http } from "viem";
import { mainnet } from "viem/chains";
import { normalize } from "viem/ens";

// ── Viem public client for ENS resolution ────────────────────────────────────

const publicClient = createPublicClient({
  chain: mainnet,
  transport: http(),
});

// ── ENS (Ethereum Name Service) ──────────────────────────────────────────────

/**
 * Resolves an ENS name (e.g. "vitalik.eth") to an Ethereum address.
 * Returns null if the name cannot be resolved.
 */
export async function resolveEns(ensName: string): Promise<string | null> {
  try {
    const address = await publicClient.getEnsAddress({
      name: normalize(ensName),
    });
    return address ?? null;
  } catch {
    return null;
  }
}

// ── SNS (Solana Name Service) ────────────────────────────────────────────────

/**
 * Resolves a Solana Name Service domain (e.g. "bonfida.sol") to a Solana
 * wallet address via the Bonfida SNS SDK proxy.
 * Returns null if the domain cannot be resolved.
 */
export async function resolveSns(solName: string): Promise<string | null> {
  try {
    // Strip trailing ".sol" if present — the proxy expects just the domain
    const domain = solName.toLowerCase().replace(/\.sol$/, "");
    const res = await fetch(
      `https://sns-sdk-proxy.bonfida.workers.dev/resolve/${encodeURIComponent(domain)}`
    );
    if (!res.ok) return null;
    const json = await res.json();
    return (json?.result as string) ?? null;
  } catch {
    return null;
  }
}

// ── TON DNS ──────────────────────────────────────────────────────────────────

/**
 * Resolves a TON DNS name (e.g. "wallet.ton") to a TON wallet address via
 * the TON API.
 * Returns null if the name cannot be resolved.
 */
export async function resolveTonDns(tonName: string): Promise<string | null> {
  try {
    const res = await fetch(
      `https://tonapi.io/v2/dns/${encodeURIComponent(tonName)}/resolve`
    );
    if (!res.ok) return null;
    const json = await res.json();
    // The resolved wallet address is nested under json.wallet.address
    return (json?.wallet?.address as string) ?? null;
  } catch {
    return null;
  }
}

// ── Name type detection ───────────────────────────────────────────────────────

/**
 * Detects whether a string is an ENS name, SNS name, TON DNS name, or not a
 * recognisable name service handle.
 */
export function detectNameType(
  name: string
): "ens" | "sns" | "ton_dns" | null {
  if (!name || typeof name !== "string") return null;
  const lower = name.trim().toLowerCase();
  if (lower.endsWith(".eth")) return "ens";
  if (lower.endsWith(".sol")) return "sns";
  if (lower.endsWith(".ton")) return "ton_dns";
  return null;
}

// ── Universal name resolver ───────────────────────────────────────────────────

/**
 * Resolves any supported name service handle to a wallet address and chain.
 * Returns null if the name type is unrecognised or resolution fails.
 */
export async function resolveName(
  name: string
): Promise<{ address: string; chain: "ethereum" | "solana" | "ton" } | null> {
  const nameType = detectNameType(name);

  if (nameType === "ens") {
    const address = await resolveEns(name);
    if (!address) return null;
    return { address, chain: "ethereum" };
  }

  if (nameType === "sns") {
    const address = await resolveSns(name);
    if (!address) return null;
    return { address, chain: "solana" };
  }

  if (nameType === "ton_dns") {
    const address = await resolveTonDns(name);
    if (!address) return null;
    return { address, chain: "ton" };
  }

  return null;
}
