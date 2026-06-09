import type { Chain } from "@/types";

// ── Chain arrays ─────────────────────────────────────────────────────────────

export const EVM_CHAINS: Chain[] = [
  "ethereum",
  "polygon",
  "arbitrum",
  "optimism",
  "base",
];

export function isEvmChain(chain: Chain): boolean {
  return EVM_CHAINS.includes(chain);
}

// ── Chain labels & colours ───────────────────────────────────────────────────

export function getChainLabel(chain: Chain): string {
  const labels: Record<Chain, string> = {
    ethereum: "Ethereum",
    polygon: "Polygon",
    arbitrum: "Arbitrum",
    optimism: "Optimism",
    base: "Base",
    solana: "Solana",
    bitcoin: "Bitcoin",
    ton: "TON",
  };
  return labels[chain];
}

export function getChainColor(chain: Chain): string {
  const colors: Record<Chain, string> = {
    ethereum: "#627EEA",
    polygon: "#8247E5",
    arbitrum: "#28A0F0",
    optimism: "#FF0420",
    base: "#0052FF",
    solana: "#9945FF",
    bitcoin: "#F7931A",
    ton: "#0098EA",
  };
  return colors[chain];
}

// ── Address detection ────────────────────────────────────────────────────────

// Base58 charset used by Solana (Bitcoin uses a subset too, checked separately)
const BASE58_REGEX = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/**
 * Detect which chain an address belongs to based on its format.
 * Returns null when the format is unrecognised.
 */
export function detectChainFromAddress(address: string): Chain | null {
  if (!address || typeof address !== "string") return null;

  const trimmed = address.trim();

  // EVM — 0x hex address (40 hex chars after 0x)
  if (/^0x[0-9a-fA-F]{40}$/.test(trimmed)) return "ethereum";

  // ENS name (.eth)
  if (trimmed.toLowerCase().endsWith(".eth")) return "ethereum";

  // SNS name (.sol)
  if (trimmed.toLowerCase().endsWith(".sol")) return "solana";

  // TON DNS name (.ton)
  if (trimmed.toLowerCase().endsWith(".ton")) return "ton";

  // TON user-friendly address (EQ or UQ prefix, base64url)
  if (/^(EQ|UQ)[A-Za-z0-9_-]{46}$/.test(trimmed)) return "ton";

  // Bitcoin native segwit (bech32) — bc1...
  if (/^bc1[a-z0-9]{25,87}$/i.test(trimmed)) return "bitcoin";

  // Bitcoin legacy / P2SH — starts with 1 or 3
  if (/^[13][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(trimmed)) return "bitcoin";

  // Solana — base58, 32–44 chars, NOT a Bitcoin address
  if (BASE58_REGEX.test(trimmed)) return "solana";

  return null;
}

/**
 * Returns true when the address is a human-readable name that requires
 * on-chain resolution before it can be used (ENS, SNS, TON DNS).
 */
export function isNameAddress(address: string): boolean {
  if (!address) return false;
  const lower = address.trim().toLowerCase();
  return lower.endsWith(".eth") || lower.endsWith(".sol") || lower.endsWith(".ton");
}
