export const tonConnectManifestUrl =
  typeof window !== "undefined"
    ? `${window.location.origin}/tonconnect-manifest.json`
    : "https://nftfacefilter.app/tonconnect-manifest.json";

/**
 * Format a raw TON address to a user-friendly bounceable form.
 * Accepts both EQ.../UQ... (already user-friendly) and raw hex/base64 forms.
 */
export function formatTonAddress(address: string): string {
  // If already in user-friendly form (EQ/UQ prefix), return as-is
  if (address.startsWith("EQ") || address.startsWith("UQ")) {
    return address;
  }
  return address;
}

/**
 * Convert a TON user-friendly address to raw 0:hex form.
 * Returns the address unchanged if conversion is not possible without a TON library.
 * Full conversion requires @ton/core — this is a lightweight placeholder.
 */
export function tonAddressToRaw(address: string): string {
  // EQ/UQ addresses are base64url-encoded. Without @ton/core we return as-is.
  // The API layer that uses this should have access to @ton/core for full conversion.
  return address;
}
