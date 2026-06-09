# Plan 2: Multi-chain NFT Fetching

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Connect wallets across EVM, Solana, Bitcoin, and TON chains, fetch NFTs from each chain's provider API, support address paste with auto-detection and name resolution, display NFTs in a filterable collection grid, and cache NFT images to Vercel Blob.

**Architecture:** Each chain has its own wallet connector module (`src/lib/wallets/`) and NFT fetcher module (`src/lib/nft/`). Wallet connections happen client-side via chain-specific SDKs (wagmi/AppKit for EVM, wallet-adapter for Solana, Sats Connect for Bitcoin, TON Connect for TON). NFT fetching is routed through Next.js API routes that call provider APIs (Alchemy, Helius, Hiro, TONAPI), normalize results into the shared `NftItem` type, and optionally cache images to Vercel Blob. The collection page provides a responsive grid UI with chain/collection filtering and search.

**Tech Stack:** wagmi v2 + @reown/appkit, @solana/wallet-adapter, sats-connect, @tonconnect/ui-react, Alchemy SDK, Helius DAS API, Hiro Ordinals API, TONAPI REST, @vercel/blob, viem, @solana/web3.js

---

## File Structure

```
src/
├── lib/
│   ├── wallets/
│   │   ├── evm.ts              # wagmi + AppKit config for EVM chains
│   │   ├── solana.ts           # Solana wallet adapter config
│   │   ├── bitcoin.ts          # Sats Connect helpers
│   │   ├── ton.ts              # TON Connect helpers
│   │   └── index.ts            # Unified wallet utils, address detection
│   ├── nft/
│   │   ├── alchemy.ts          # Alchemy NFT fetcher (EVM chains)
│   │   ├── helius.ts           # Helius DAS fetcher (Solana)
│   │   ├── hiro.ts             # Hiro Ordinals fetcher (Bitcoin)
│   │   ├── tonapi.ts           # TONAPI fetcher (TON)
│   │   ├── resolve-name.ts     # ENS / SNS / TON DNS resolution
│   │   ├── normalize.ts        # Normalize API responses to NftItem
│   │   └── index.ts            # Unified fetch dispatcher
│   └── blob-cache.ts           # Vercel Blob image caching utility
├── components/
│   ├── wallet/
│   │   ├── connect-wallet-dialog.tsx   # Multi-chain wallet connect dialog
│   │   ├── wallet-list.tsx             # Connected wallets list
│   │   ├── address-paste-input.tsx     # Address paste with auto-detection
│   │   └── chain-badge.tsx             # Chain icon + name badge
│   └── collection/
│       ├── nft-grid.tsx                # NFT collection grid
│       ├── nft-card.tsx                # Individual NFT card
│       ├── collection-filters.tsx      # Filter bar (chain, collection, search)
│       └── collection-header.tsx       # Header with wallet connect + paste
├── app/
│   ├── collection/
│   │   └── page.tsx            # Updated collection page (replaces stub)
│   └── api/
│       ├── nft/
│       │   ├── fetch/
│       │   │   └── route.ts    # POST: fetch NFTs for address + chain
│       │   └── cache-image/
│       │       └── route.ts    # POST: cache NFT image to Vercel Blob
│       └── resolve/
│           └── route.ts        # POST: resolve ENS/SNS/TON DNS to address
├── components/
│   └── providers.tsx           # Updated with wallet providers
├── stores/
│   └── app-store.ts            # Updated with NFT filter state
└── types/
    └── index.ts                # Updated with NFT API response types
public/
└── tonconnect-manifest.json    # TON Connect manifest (real content)
.env.local                      # Updated with API keys
```

---

### Task 1: Install All Dependencies

**Files:**
- Modify: `package.json`
- Modify: `.env.local`

- [ ] **Step 1: Install EVM wallet packages (wagmi, viem, AppKit)**

```bash
npm i wagmi viem @tanstack/react-query @reown/appkit @reown/appkit-adapter-wagmi
```

Expected: Packages installed without errors.

- [ ] **Step 2: Install Solana wallet packages**

```bash
npm i @solana/wallet-adapter-base @solana/wallet-adapter-react @solana/wallet-adapter-react-ui @solana/wallet-adapter-wallets @solana/web3.js@1
```

Expected: Packages installed. Note: using @solana/web3.js v1 for wallet-adapter compatibility.

- [ ] **Step 3: Install Bitcoin wallet packages**

```bash
npm i sats-connect
```

Expected: Package installed.

- [ ] **Step 4: Install TON wallet packages**

```bash
npm i @tonconnect/ui-react
```

Expected: Package installed.

- [ ] **Step 5: Install NFT provider and utility packages**

```bash
npm i alchemy-sdk @vercel/blob
```

Expected: Packages installed.

- [ ] **Step 6: Add API keys to .env.local**

Append the following to `.env.local`:
```env
# Wallet Connect
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=your-walletconnect-project-id
NEXT_PUBLIC_REOWN_PROJECT_ID=your-reown-project-id

# NFT API Keys
ALCHEMY_API_KEY=your-alchemy-api-key
HELIUS_API_KEY=your-helius-api-key
HIRO_API_KEY=your-hiro-api-key
TONAPI_KEY=your-tonapi-key

# Vercel Blob
BLOB_READ_WRITE_TOKEN=your-vercel-blob-token

# Solana RPC
NEXT_PUBLIC_SOLANA_RPC_URL=https://mainnet.helius-rpc.com/?api-key=your-helius-api-key
```

- [ ] **Step 7: Verify all packages installed**

```bash
npx tsc --noEmit
```

Expected: No type errors from the new imports (may need to configure tsconfig if needed). If there are resolution issues, they will be addressed in later tasks when files are created.

- [ ] **Step 8: Commit**

```bash
git add package.json package-lock.json
git commit -m "feat: install multi-chain wallet and NFT fetching dependencies"
```

---

### Task 2: EVM Wallet Configuration (wagmi + AppKit)

**Files:**
- Create: `src/lib/wallets/evm.ts`

- [ ] **Step 1: Create the EVM wallet configuration file**

Create `src/lib/wallets/evm.ts`:
```ts
import { cookieStorage, createStorage, http } from "wagmi";
import { mainnet, polygon, arbitrum, optimism, base } from "wagmi/chains";
import { WagmiAdapter } from "@reown/appkit-adapter-wagmi";

export const projectId = process.env.NEXT_PUBLIC_REOWN_PROJECT_ID ?? "";

if (!projectId && typeof window !== "undefined") {
  console.warn("NEXT_PUBLIC_REOWN_PROJECT_ID is not set");
}

export const evmChains = [mainnet, polygon, arbitrum, optimism, base] as const;

export const evmNetworks = evmChains.map((chain) => ({
  id: chain.id,
  name: chain.name,
  nativeCurrency: chain.nativeCurrency,
  rpcUrls: chain.rpcUrls,
  blockExplorers: chain.blockExplorers,
  chainId: chain.id,
  chainNamespace: "eip155" as const,
}));

export const wagmiAdapter = new WagmiAdapter({
  storage: createStorage({ storage: cookieStorage }),
  ssr: true,
  projectId,
  networks: evmChains,
  transports: {
    [mainnet.id]: http(),
    [polygon.id]: http(),
    [arbitrum.id]: http(),
    [optimism.id]: http(),
    [base.id]: http(),
  },
});

export const wagmiConfig = wagmiAdapter.wagmiConfig;

/**
 * Maps an EVM chain ID to the app's Chain type string.
 */
export function evmChainIdToChain(
  chainId: number
): "ethereum" | "polygon" | "arbitrum" | "optimism" | "base" | null {
  switch (chainId) {
    case 1:
      return "ethereum";
    case 137:
      return "polygon";
    case 42161:
      return "arbitrum";
    case 10:
      return "optimism";
    case 8453:
      return "base";
    default:
      return null;
  }
}

/**
 * Maps the app's Chain type string to an EVM chain ID.
 */
export function chainToEvmChainId(
  chain: "ethereum" | "polygon" | "arbitrum" | "optimism" | "base"
): number {
  switch (chain) {
    case "ethereum":
      return 1;
    case "polygon":
      return 137;
    case "arbitrum":
      return 42161;
    case "optimism":
      return 10;
    case "base":
      return 8453;
  }
}
```

- [ ] **Step 2: Verify the file compiles**

```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Commit**

```bash
git add src/lib/wallets/evm.ts
git commit -m "feat: add EVM wallet configuration with wagmi and AppKit"
```

---

### Task 3: Solana, Bitcoin, and TON Wallet Configuration

**Files:**
- Create: `src/lib/wallets/solana.ts`
- Create: `src/lib/wallets/bitcoin.ts`
- Create: `src/lib/wallets/ton.ts`
- Create: `src/lib/wallets/index.ts`
- Update: `public/tonconnect-manifest.json`

- [ ] **Step 1: Create Solana wallet configuration**

Create `src/lib/wallets/solana.ts`:
```ts
import { WalletAdapterNetwork } from "@solana/wallet-adapter-base";
import { PhantomWalletAdapter, SolflareWalletAdapter, BackpackWalletAdapter } from "@solana/wallet-adapter-wallets";
import { clusterApiUrl, Connection } from "@solana/web3.js";

export const solanaNetwork = WalletAdapterNetwork.Mainnet;

export const solanaEndpoint =
  process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? clusterApiUrl(solanaNetwork);

export const solanaConnection = new Connection(solanaEndpoint, "confirmed");

export function getSolanaWallets() {
  return [
    new PhantomWalletAdapter(),
    new SolflareWalletAdapter(),
    new BackpackWalletAdapter(),
  ];
}
```

- [ ] **Step 2: Create Bitcoin wallet helpers**

Create `src/lib/wallets/bitcoin.ts`:
```ts
import {
  getAddress,
  type GetAddressOptions,
  AddressPurpose,
  BitcoinNetworkType,
  type GetAddressResponse,
} from "sats-connect";

export interface BitcoinAddresses {
  ordinals: string; // taproot address for ordinals
  payment: string; // native segwit address for payments
}

/**
 * Request Bitcoin addresses from a Sats Connect compatible wallet.
 * Returns the ordinals (taproot) and payment (segwit) addresses.
 */
export async function connectBitcoinWallet(): Promise<BitcoinAddresses> {
  return new Promise((resolve, reject) => {
    const getAddressOptions: GetAddressOptions = {
      payload: {
        purposes: [AddressPurpose.Ordinals, AddressPurpose.Payment],
        message: "NFT Face Filter needs your Bitcoin addresses to fetch Ordinals",
        network: {
          type: BitcoinNetworkType.Mainnet,
        },
      },
      onFinish: (response: GetAddressResponse) => {
        const ordinalsAddr = response.addresses.find(
          (a) => a.purpose === AddressPurpose.Ordinals
        );
        const paymentAddr = response.addresses.find(
          (a) => a.purpose === AddressPurpose.Payment
        );
        if (!ordinalsAddr) {
          reject(new Error("No ordinals address returned"));
          return;
        }
        resolve({
          ordinals: ordinalsAddr.address,
          payment: paymentAddr?.address ?? ordinalsAddr.address,
        });
      },
      onCancel: () => {
        reject(new Error("User cancelled Bitcoin wallet connection"));
      },
    };

    getAddress(getAddressOptions);
  });
}
```

- [ ] **Step 3: Create TON wallet helpers**

Create `src/lib/wallets/ton.ts`:
```ts
/**
 * TON Connect configuration.
 * The manifest URL must be publicly accessible for TON wallets to verify the app.
 */

export const tonConnectManifestUrl =
  typeof window !== "undefined"
    ? `${window.location.origin}/tonconnect-manifest.json`
    : "https://localhost:3000/tonconnect-manifest.json";

/**
 * Convert a TON raw address (0:hex) to user-friendly form (EQ/UQ prefix).
 * This is a simplified version; for production, use the @ton/ton library.
 */
export function formatTonAddress(rawAddress: string): string {
  // If already in user-friendly format, return as-is
  if (rawAddress.startsWith("EQ") || rawAddress.startsWith("UQ")) {
    return rawAddress;
  }
  // Raw addresses start with "0:" — return as-is for API use
  return rawAddress;
}

/**
 * Convert a user-friendly TON address to raw format for API calls.
 */
export function tonAddressToRaw(address: string): string {
  // If already raw, return as-is
  if (address.includes(":")) {
    return address;
  }
  // User-friendly addresses need conversion — APIs typically accept both formats
  return address;
}
```

- [ ] **Step 4: Create the TON Connect manifest**

Create `public/tonconnect-manifest.json`:
```json
{
  "url": "https://nftfacefilter.app",
  "name": "NFT Face Filter",
  "iconUrl": "https://nftfacefilter.app/icons/icon-192.png",
  "termsOfUseUrl": "https://nftfacefilter.app/terms",
  "privacyPolicyUrl": "https://nftfacefilter.app/privacy"
}
```

- [ ] **Step 5: Create the unified wallet utilities module**

Create `src/lib/wallets/index.ts`:
```ts
import type { Chain } from "@/types";

/**
 * Detect which chain an address belongs to based on its format.
 * Returns null if the format is unrecognized.
 */
export function detectChainFromAddress(
  address: string
): { chain: Chain; address: string } | null {
  const trimmed = address.trim();

  // ENS names (.eth)
  if (trimmed.endsWith(".eth")) {
    return { chain: "ethereum", address: trimmed };
  }

  // SNS names (.sol)
  if (trimmed.endsWith(".sol")) {
    return { chain: "solana", address: trimmed };
  }

  // TON DNS names (.ton or .t.me)
  if (trimmed.endsWith(".ton") || trimmed.endsWith(".t.me")) {
    return { chain: "ton", address: trimmed };
  }

  // EVM addresses: 0x followed by 40 hex chars
  if (/^0x[a-fA-F0-9]{40}$/.test(trimmed)) {
    // Default to ethereum; user can switch chain in the UI
    return { chain: "ethereum", address: trimmed };
  }

  // Solana addresses: base58, 32-44 chars, no 0/O/I/l
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(trimmed)) {
    return { chain: "solana", address: trimmed };
  }

  // Bitcoin taproot (bc1p) or segwit (bc1q) addresses
  if (/^bc1[pq][a-zA-HJ-NP-Z0-9]{38,62}$/.test(trimmed)) {
    return { chain: "bitcoin", address: trimmed };
  }

  // Bitcoin legacy addresses (1... or 3...)
  if (/^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(trimmed)) {
    return { chain: "bitcoin", address: trimmed };
  }

  // TON addresses: EQ or UQ followed by 46 base64 chars
  if (/^[EU]Q[A-Za-z0-9_-]{46}$/.test(trimmed)) {
    return { chain: "ton", address: trimmed };
  }

  // TON raw addresses: 0: followed by 64 hex chars
  if (/^0:[a-fA-F0-9]{64}$/.test(trimmed)) {
    return { chain: "ton", address: trimmed };
  }

  return null;
}

/**
 * Check if an address string looks like a name that needs resolution
 * (ENS, SNS, TON DNS) rather than a raw address.
 */
export function isNameAddress(address: string): boolean {
  const trimmed = address.trim().toLowerCase();
  return (
    trimmed.endsWith(".eth") ||
    trimmed.endsWith(".sol") ||
    trimmed.endsWith(".ton") ||
    trimmed.endsWith(".t.me")
  );
}

/**
 * Get a display-friendly label for a chain.
 */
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

/**
 * Get the chain's native color for UI elements.
 */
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

/**
 * All EVM chains for iteration.
 */
export const EVM_CHAINS: Chain[] = [
  "ethereum",
  "polygon",
  "arbitrum",
  "optimism",
  "base",
];

/**
 * Check if a chain is an EVM chain.
 */
export function isEvmChain(chain: Chain): boolean {
  return EVM_CHAINS.includes(chain);
}
```

- [ ] **Step 6: Verify all wallet files compile**

```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 7: Commit**

```bash
git add src/lib/wallets/ public/tonconnect-manifest.json
git commit -m "feat: add Solana, Bitcoin, TON wallet configs and unified wallet utils"
```

---

### Task 4: NFT Fetcher Modules (Alchemy, Helius, Hiro, TONAPI)

**Files:**
- Create: `src/lib/nft/alchemy.ts`
- Create: `src/lib/nft/helius.ts`
- Create: `src/lib/nft/hiro.ts`
- Create: `src/lib/nft/tonapi.ts`
- Create: `src/lib/nft/normalize.ts`
- Create: `src/lib/nft/index.ts`

- [ ] **Step 1: Create the Alchemy NFT fetcher for EVM chains**

Create `src/lib/nft/alchemy.ts`:
```ts
import { Alchemy, Network } from "alchemy-sdk";
import type { Chain, NftItem } from "@/types";

const alchemyApiKey = process.env.ALCHEMY_API_KEY ?? "";

/**
 * Map our Chain type to Alchemy's Network enum.
 */
function chainToAlchemyNetwork(chain: Chain): Network | null {
  switch (chain) {
    case "ethereum":
      return Network.ETH_MAINNET;
    case "polygon":
      return Network.MATIC_MAINNET;
    case "arbitrum":
      return Network.ARB_MAINNET;
    case "optimism":
      return Network.OPT_MAINNET;
    case "base":
      return Network.BASE_MAINNET;
    default:
      return null;
  }
}

/**
 * Create an Alchemy client for the specified chain.
 */
function getAlchemyClient(chain: Chain): Alchemy | null {
  const network = chainToAlchemyNetwork(chain);
  if (!network) return null;
  return new Alchemy({ apiKey: alchemyApiKey, network });
}

/**
 * Resolve the best available image URL from Alchemy NFT metadata.
 */
function resolveImageUrl(nft: {
  image: {
    cachedUrl?: string | null;
    thumbnailUrl?: string | null;
    pngUrl?: string | null;
    originalUrl?: string | null;
  };
  raw?: { metadata?: { image?: string } };
}): string {
  return (
    nft.image.cachedUrl ??
    nft.image.pngUrl ??
    nft.image.thumbnailUrl ??
    nft.image.originalUrl ??
    nft.raw?.metadata?.image ??
    ""
  );
}

export interface AlchemyFetchResult {
  nfts: NftItem[];
  pageKey: string | undefined;
}

/**
 * Fetch NFTs owned by an address on a given EVM chain via Alchemy.
 *
 * @param address - The wallet address (checksummed or lowercase)
 * @param chain - The EVM chain to query
 * @param pageKey - Optional pagination key from a previous request
 * @returns Normalized NftItem array and optional next page key
 */
export async function fetchAlchemyNfts(
  address: string,
  chain: Chain,
  pageKey?: string
): Promise<AlchemyFetchResult> {
  const alchemy = getAlchemyClient(chain);
  if (!alchemy) {
    return { nfts: [], pageKey: undefined };
  }

  const response = await alchemy.nft.getNftsForOwner(address, {
    pageKey,
    pageSize: 100,
  });

  const nfts: NftItem[] = response.ownedNfts
    .map((nft) => {
      const imageUrl = resolveImageUrl(nft);
      if (!imageUrl) return null;

      return {
        id: `${chain}-${nft.contract.address}-${nft.tokenId}`,
        name: nft.name ?? nft.raw?.metadata?.name ?? `#${nft.tokenId}`,
        collection:
          nft.contract.name ??
          nft.contract.openSeaMetadata?.collectionName ??
          "Unknown Collection",
        imageUrl,
        chain,
        contractAddress: nft.contract.address,
        tokenId: nft.tokenId,
      } satisfies NftItem;
    })
    .filter((item): item is NftItem => item !== null);

  return { nfts, pageKey: response.pageKey };
}
```

- [ ] **Step 2: Create the Helius DAS fetcher for Solana**

Create `src/lib/nft/helius.ts`:
```ts
import type { NftItem } from "@/types";

const heliusApiKey = process.env.HELIUS_API_KEY ?? "";
const heliusRpcUrl = `https://mainnet.helius-rpc.com/?api-key=${heliusApiKey}`;

interface HeliusAsset {
  id: string;
  content: {
    json_uri: string;
    metadata: {
      name: string;
      symbol: string;
    };
    files?: Array<{
      uri: string;
      cdn_uri?: string;
      mime?: string;
    }>;
    links?: {
      image?: string;
    };
  };
  grouping?: Array<{
    group_key: string;
    group_value: string;
    collection_metadata?: {
      name?: string;
    };
  }>;
  compression?: {
    compressed: boolean;
  };
}

interface HeliusDasResponse {
  result: {
    total: number;
    limit: number;
    page: number;
    items: HeliusAsset[];
  };
}

/**
 * Resolve the best image URL from a Helius asset.
 */
function resolveHeliusImage(asset: HeliusAsset): string {
  // Prefer CDN-hosted files
  if (asset.content.files && asset.content.files.length > 0) {
    const imageFile = asset.content.files.find(
      (f) => f.mime?.startsWith("image/") || !f.mime
    );
    if (imageFile) {
      return imageFile.cdn_uri ?? imageFile.uri;
    }
  }

  // Fallback to links.image
  if (asset.content.links?.image) {
    return asset.content.links.image;
  }

  return "";
}

/**
 * Get the collection name from Helius asset grouping.
 */
function getCollectionName(asset: HeliusAsset): string {
  if (asset.grouping) {
    const collection = asset.grouping.find(
      (g) => g.group_key === "collection"
    );
    if (collection?.collection_metadata?.name) {
      return collection.collection_metadata.name;
    }
  }
  return asset.content.metadata.symbol || "Unknown Collection";
}

export interface HeliusFetchResult {
  nfts: NftItem[];
  page: number;
  total: number;
}

/**
 * Fetch NFTs owned by a Solana address via Helius DAS API.
 *
 * @param address - The Solana wallet address (base58)
 * @param page - Page number (1-indexed)
 * @returns Normalized NftItem array, current page, and total count
 */
export async function fetchHeliusNfts(
  address: string,
  page: number = 1
): Promise<HeliusFetchResult> {
  const response = await fetch(heliusRpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: "nft-fetch",
      method: "getAssetsByOwner",
      params: {
        ownerAddress: address,
        page,
        limit: 100,
        displayOptions: {
          showCollectionMetadata: true,
          showFungible: false,
          showNativeBalance: false,
        },
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Helius API error: ${response.status} ${response.statusText}`);
  }

  const data: HeliusDasResponse = await response.json();

  const nfts: NftItem[] = data.result.items
    .map((asset) => {
      const imageUrl = resolveHeliusImage(asset);
      if (!imageUrl) return null;

      return {
        id: `solana-${asset.id}`,
        name: asset.content.metadata.name || `Solana NFT`,
        collection: getCollectionName(asset),
        imageUrl,
        chain: "solana" as const,
        contractAddress: asset.id,
        tokenId: asset.id,
      } satisfies NftItem;
    })
    .filter((item): item is NftItem => item !== null);

  return {
    nfts,
    page: data.result.page,
    total: data.result.total,
  };
}
```

- [ ] **Step 3: Create the Hiro Ordinals fetcher for Bitcoin**

Create `src/lib/nft/hiro.ts`:
```ts
import type { NftItem } from "@/types";

const hiroApiBase = "https://api.hiro.so";
const hiroApiKey = process.env.HIRO_API_KEY ?? "";

interface HiroInscription {
  id: string;
  number: number;
  address: string;
  genesis_address: string;
  genesis_block_height: number;
  genesis_block_hash: string;
  genesis_tx_id: string;
  genesis_fee: string;
  genesis_timestamp: number;
  tx_id: string;
  location: string;
  output: string;
  value: string;
  offset: string;
  sat_ordinal: string;
  sat_rarity: string;
  sat_coinbase_height: number;
  mime_type: string;
  content_type: string;
  content_length: number;
  timestamp: number;
  curse_type: string | null;
  recursive: boolean;
  recursion_refs: string[] | null;
}

interface HiroInscriptionsResponse {
  limit: number;
  offset: number;
  total: number;
  results: HiroInscription[];
}

/**
 * Build the content URL for an inscription.
 */
function inscriptionContentUrl(inscriptionId: string): string {
  return `${hiroApiBase}/ordinals/v1/inscriptions/${inscriptionId}/content`;
}

/**
 * Check if an inscription has an image content type.
 */
function isImageInscription(inscription: HiroInscription): boolean {
  return (
    inscription.content_type.startsWith("image/") ||
    inscription.mime_type.startsWith("image/")
  );
}

export interface HiroFetchResult {
  nfts: NftItem[];
  offset: number;
  total: number;
}

/**
 * Fetch Ordinals inscriptions owned by a Bitcoin address via Hiro API.
 *
 * @param address - The Bitcoin address (taproot bc1p preferred)
 * @param offset - Pagination offset
 * @returns Normalized NftItem array, current offset, and total count
 */
export async function fetchHiroOrdinals(
  address: string,
  offset: number = 0
): Promise<HiroFetchResult> {
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (hiroApiKey) {
    headers["x-hiro-api-key"] = hiroApiKey;
  }

  const url = new URL(`${hiroApiBase}/ordinals/v1/inscriptions`);
  url.searchParams.set("address", address);
  url.searchParams.set("limit", "60");
  url.searchParams.set("offset", String(offset));
  url.searchParams.set("order_by", "genesis_block_height");
  url.searchParams.set("order", "desc");

  const response = await fetch(url.toString(), { headers });

  if (!response.ok) {
    throw new Error(`Hiro API error: ${response.status} ${response.statusText}`);
  }

  const data: HiroInscriptionsResponse = await response.json();

  const nfts: NftItem[] = data.results
    .filter(isImageInscription)
    .map((inscription) => ({
      id: `bitcoin-${inscription.id}`,
      name: `Inscription #${inscription.number}`,
      collection: inscription.sat_rarity !== "common"
        ? `${inscription.sat_rarity.charAt(0).toUpperCase()}${inscription.sat_rarity.slice(1)} Sat`
        : "Ordinals",
      imageUrl: inscriptionContentUrl(inscription.id),
      chain: "bitcoin" as const,
      contractAddress: inscription.genesis_tx_id,
      tokenId: inscription.id,
    }));

  return {
    nfts,
    offset: data.offset + data.results.length,
    total: data.total,
  };
}
```

- [ ] **Step 4: Create the TONAPI fetcher for TON**

Create `src/lib/nft/tonapi.ts`:
```ts
import type { NftItem } from "@/types";

const tonapiBase = "https://tonapi.io/v2";
const tonapiKey = process.env.TONAPI_KEY ?? "";

interface TonNftItem {
  address: string;
  index: number;
  owner?: {
    address: string;
    name?: string;
    is_scam: boolean;
  };
  collection?: {
    address: string;
    name: string;
    description?: string;
  };
  verified: boolean;
  metadata: Record<string, unknown> & {
    name?: string;
    description?: string;
    image?: string;
    marketplace?: string;
  };
  previews?: Array<{
    resolution: string;
    url: string;
  }>;
  approved_by: string[] | null;
}

interface TonNftsResponse {
  nft_items: TonNftItem[];
}

/**
 * Resolve the best image URL from a TON NFT item.
 * Prefers higher-resolution previews, falls back to metadata.image.
 */
function resolveTonImage(item: TonNftItem): string {
  // Prefer the highest-resolution preview
  if (item.previews && item.previews.length > 0) {
    // Sort by resolution: "1500x1500" > "500x500" > "100x100"
    const sorted = [...item.previews].sort((a, b) => {
      const aRes = parseInt(a.resolution.split("x")[0] ?? "0");
      const bRes = parseInt(b.resolution.split("x")[0] ?? "0");
      return bRes - aRes;
    });
    return sorted[0].url;
  }

  // Fallback to metadata image
  if (item.metadata.image) {
    return item.metadata.image as string;
  }

  return "";
}

export interface TonapiFetchResult {
  nfts: NftItem[];
}

/**
 * Fetch NFTs owned by a TON address via TONAPI.
 *
 * @param address - The TON address (user-friendly EQ/UQ or raw 0:hex)
 * @returns Normalized NftItem array
 */
export async function fetchTonNfts(
  address: string
): Promise<TonapiFetchResult> {
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (tonapiKey) {
    headers["Authorization"] = `Bearer ${tonapiKey}`;
  }

  const url = new URL(`${tonapiBase}/accounts/${address}/nfts`);
  url.searchParams.set("limit", "1000");
  url.searchParams.set("indirect_ownership", "false");

  const response = await fetch(url.toString(), { headers });

  if (!response.ok) {
    throw new Error(`TONAPI error: ${response.status} ${response.statusText}`);
  }

  const data: TonNftsResponse = await response.json();

  const nfts: NftItem[] = data.nft_items
    .map((item) => {
      const imageUrl = resolveTonImage(item);
      if (!imageUrl) return null;

      return {
        id: `ton-${item.address}`,
        name: (item.metadata.name as string) ?? `TON NFT #${item.index}`,
        collection: item.collection?.name ?? "TON NFT",
        imageUrl,
        chain: "ton" as const,
        contractAddress: item.collection?.address ?? item.address,
        tokenId: item.address,
      } satisfies NftItem;
    })
    .filter((item): item is NftItem => item !== null);

  return { nfts };
}
```

- [ ] **Step 5: Create the normalize utility**

Create `src/lib/nft/normalize.ts`:
```ts
import type { NftItem } from "@/types";

/**
 * Normalize an IPFS URI to an HTTP gateway URL.
 * Handles ipfs://, ipfs://ipfs/, and plain CID formats.
 */
export function resolveIpfsUri(uri: string): string {
  if (!uri) return "";

  // Already an HTTP URL
  if (uri.startsWith("http://") || uri.startsWith("https://")) {
    return uri;
  }

  // ipfs://ipfs/CID or ipfs://CID
  if (uri.startsWith("ipfs://")) {
    const path = uri.replace("ipfs://ipfs/", "").replace("ipfs://", "");
    return `https://ipfs.io/ipfs/${path}`;
  }

  // ar:// Arweave protocol
  if (uri.startsWith("ar://")) {
    const txId = uri.replace("ar://", "");
    return `https://arweave.net/${txId}`;
  }

  // Bare CID (starts with Qm or bafy)
  if (uri.startsWith("Qm") || uri.startsWith("bafy")) {
    return `https://ipfs.io/ipfs/${uri}`;
  }

  return uri;
}

/**
 * Normalize all image URLs in an array of NftItems.
 * Resolves IPFS and Arweave URIs to HTTP gateway URLs.
 */
export function normalizeNftImages(nfts: NftItem[]): NftItem[] {
  return nfts.map((nft) => ({
    ...nft,
    imageUrl: resolveIpfsUri(nft.imageUrl),
  }));
}

/**
 * Deduplicate NFTs by their id field.
 */
export function deduplicateNfts(nfts: NftItem[]): NftItem[] {
  const seen = new Set<string>();
  return nfts.filter((nft) => {
    if (seen.has(nft.id)) return false;
    seen.add(nft.id);
    return true;
  });
}

/**
 * Extract unique collection names from an NFT array.
 */
export function getUniqueCollections(nfts: NftItem[]): string[] {
  const collections = new Set(nfts.map((nft) => nft.collection));
  return Array.from(collections).sort();
}
```

- [ ] **Step 6: Create the unified NFT fetch dispatcher**

Create `src/lib/nft/index.ts`:
```ts
import type { Chain, NftItem } from "@/types";
import { fetchAlchemyNfts } from "./alchemy";
import { fetchHeliusNfts } from "./helius";
import { fetchHiroOrdinals } from "./hiro";
import { fetchTonNfts } from "./tonapi";
import { normalizeNftImages, deduplicateNfts } from "./normalize";
import { isEvmChain } from "@/lib/wallets";

export interface FetchNftsResult {
  nfts: NftItem[];
  hasMore: boolean;
  cursor?: string;
}

/**
 * Fetch NFTs for a given address and chain.
 * Routes to the appropriate provider API and normalizes results.
 *
 * @param address - Wallet address
 * @param chain - The blockchain to query
 * @param cursor - Optional pagination cursor (format varies by chain)
 * @returns Normalized and deduplicated NftItem array with pagination info
 */
export async function fetchNftsForAddress(
  address: string,
  chain: Chain,
  cursor?: string
): Promise<FetchNftsResult> {
  let nfts: NftItem[] = [];
  let hasMore = false;
  let nextCursor: string | undefined;

  if (isEvmChain(chain)) {
    const result = await fetchAlchemyNfts(address, chain, cursor);
    nfts = result.nfts;
    hasMore = !!result.pageKey;
    nextCursor = result.pageKey;
  } else if (chain === "solana") {
    const page = cursor ? parseInt(cursor, 10) : 1;
    const result = await fetchHeliusNfts(address, page);
    nfts = result.nfts;
    hasMore = result.page * 100 < result.total;
    nextCursor = hasMore ? String(page + 1) : undefined;
  } else if (chain === "bitcoin") {
    const offset = cursor ? parseInt(cursor, 10) : 0;
    const result = await fetchHiroOrdinals(address, offset);
    nfts = result.nfts;
    hasMore = result.offset < result.total;
    nextCursor = hasMore ? String(result.offset) : undefined;
  } else if (chain === "ton") {
    const result = await fetchTonNfts(address);
    nfts = result.nfts;
    hasMore = false;
    nextCursor = undefined;
  }

  // Normalize IPFS/Arweave URIs and deduplicate
  nfts = deduplicateNfts(normalizeNftImages(nfts));

  return { nfts, hasMore, cursor: nextCursor };
}

/**
 * Fetch NFTs from all EVM chains for an address in parallel.
 * Returns combined results across Ethereum, Polygon, Arbitrum, Optimism, and Base.
 */
export async function fetchAllEvmNfts(
  address: string
): Promise<NftItem[]> {
  const evmChains: Chain[] = ["ethereum", "polygon", "arbitrum", "optimism", "base"];

  const results = await Promise.allSettled(
    evmChains.map((chain) => fetchNftsForAddress(address, chain))
  );

  const allNfts: NftItem[] = [];
  for (const result of results) {
    if (result.status === "fulfilled") {
      allNfts.push(...result.nfts);
    }
  }

  return deduplicateNfts(allNfts);
}
```

- [ ] **Step 7: Verify all NFT fetcher files compile**

```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 8: Commit**

```bash
git add src/lib/nft/
git commit -m "feat: add NFT fetcher modules for Alchemy, Helius, Hiro, and TONAPI"
```

---

### Task 5: Name Resolution (ENS, SNS, TON DNS)

**Files:**
- Create: `src/lib/nft/resolve-name.ts`
- Create: `src/app/api/resolve/route.ts`

- [ ] **Step 1: Create the name resolution module**

Create `src/lib/nft/resolve-name.ts`:
```ts
import { createPublicClient, http, normalize } from "viem";
import { mainnet } from "viem/chains";
import { Connection } from "@solana/web3.js";

const ethereumClient = createPublicClient({
  chain: mainnet,
  transport: http(),
});

/**
 * Resolve an ENS name to an Ethereum address.
 *
 * @param ensName - The ENS name (e.g., "vitalik.eth")
 * @returns The resolved Ethereum address, or null if not found
 */
export async function resolveEns(ensName: string): Promise<string | null> {
  try {
    const address = await ethereumClient.getEnsAddress({
      name: normalize(ensName),
    });
    return address;
  } catch (error) {
    console.error("ENS resolution failed:", error);
    return null;
  }
}

/**
 * Resolve an SNS (.sol) name to a Solana address using the SNS SDK approach.
 * Uses the Solana Name Service program to look up the domain.
 *
 * @param solName - The SNS name (e.g., "toly.sol")
 * @returns The resolved Solana address, or null if not found
 */
export async function resolveSns(solName: string): Promise<string | null> {
  try {
    // Strip the .sol suffix
    const domain = solName.replace(/\.sol$/, "");

    // Use the public SNS resolution API
    const response = await fetch(
      `https://sns-sdk-proxy.bonfida.workers.dev/resolve/${domain}`
    );

    if (!response.ok) {
      return null;
    }

    const data: { s: string; result: string } = await response.json();
    if (data.s === "ok" && data.result) {
      return data.result;
    }

    return null;
  } catch (error) {
    console.error("SNS resolution failed:", error);
    return null;
  }
}

/**
 * Resolve a TON DNS name (.ton or .t.me) to a TON address.
 * Uses the TONAPI DNS resolution endpoint.
 *
 * @param tonName - The TON DNS name (e.g., "alice.ton")
 * @returns The resolved TON address, or null if not found
 */
export async function resolveTonDns(tonName: string): Promise<string | null> {
  try {
    const tonapiKey = process.env.TONAPI_KEY ?? "";
    const headers: Record<string, string> = {
      Accept: "application/json",
    };
    if (tonapiKey) {
      headers["Authorization"] = `Bearer ${tonapiKey}`;
    }

    const response = await fetch(
      `https://tonapi.io/v2/dns/${encodeURIComponent(tonName)}/resolve`,
      { headers }
    );

    if (!response.ok) {
      return null;
    }

    const data = await response.json();

    // Look for the wallet record in the DNS resolution response
    if (data.wallet?.address) {
      return data.wallet.address as string;
    }

    return null;
  } catch (error) {
    console.error("TON DNS resolution failed:", error);
    return null;
  }
}

export type NameType = "ens" | "sns" | "ton_dns";

/**
 * Detect the type of name from its suffix.
 */
export function detectNameType(name: string): NameType | null {
  const lower = name.trim().toLowerCase();
  if (lower.endsWith(".eth")) return "ens";
  if (lower.endsWith(".sol")) return "sns";
  if (lower.endsWith(".ton") || lower.endsWith(".t.me")) return "ton_dns";
  return null;
}

/**
 * Resolve any supported name to its address.
 * Returns the resolved address and detected chain, or null if resolution fails.
 */
export async function resolveName(
  name: string
): Promise<{ address: string; chain: "ethereum" | "solana" | "ton" } | null> {
  const nameType = detectNameType(name);

  switch (nameType) {
    case "ens": {
      const address = await resolveEns(name);
      return address ? { address, chain: "ethereum" } : null;
    }
    case "sns": {
      const address = await resolveSns(name);
      return address ? { address, chain: "solana" } : null;
    }
    case "ton_dns": {
      const address = await resolveTonDns(name);
      return address ? { address, chain: "ton" } : null;
    }
    default:
      return null;
  }
}
```

- [ ] **Step 2: Create the name resolution API route**

Create `src/app/api/resolve/route.ts`:
```ts
import { NextRequest, NextResponse } from "next/server";
import { resolveName, detectNameType } from "@/lib/nft/resolve-name";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name } = body as { name: string };

    if (!name || typeof name !== "string") {
      return NextResponse.json(
        { error: "Missing or invalid 'name' parameter" },
        { status: 400 }
      );
    }

    const trimmedName = name.trim().toLowerCase();
    const nameType = detectNameType(trimmedName);

    if (!nameType) {
      return NextResponse.json(
        { error: "Unsupported name format. Supported: .eth, .sol, .ton, .t.me" },
        { status: 400 }
      );
    }

    const result = await resolveName(trimmedName);

    if (!result) {
      return NextResponse.json(
        { error: `Could not resolve "${trimmedName}"` },
        { status: 404 }
      );
    }

    return NextResponse.json({
      name: trimmedName,
      nameType,
      address: result.address,
      chain: result.chain,
    });
  } catch (error) {
    console.error("Name resolution error:", error);
    return NextResponse.json(
      { error: "Internal server error during name resolution" },
      { status: 500 }
    );
  }
}
```

- [ ] **Step 3: Verify the resolve module compiles**

```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 4: Commit**

```bash
git add src/lib/nft/resolve-name.ts src/app/api/resolve/
git commit -m "feat: add ENS, SNS, and TON DNS name resolution with API route"
```

---

### Task 6: NFT Fetch API Route and Vercel Blob Image Cache

**Files:**
- Create: `src/lib/blob-cache.ts`
- Create: `src/app/api/nft/fetch/route.ts`
- Create: `src/app/api/nft/cache-image/route.ts`

- [ ] **Step 1: Create the Vercel Blob image caching utility**

Create `src/lib/blob-cache.ts`:
```ts
import { put, head } from "@vercel/blob";

/**
 * Generate a deterministic blob path for an NFT image.
 * Uses chain + contract + tokenId to create a unique key.
 */
export function getNftBlobPath(
  chain: string,
  contractAddress: string,
  tokenId: string
): string {
  // Sanitize inputs for use as path segments
  const sanitize = (s: string) =>
    s.replace(/[^a-zA-Z0-9_-]/g, "_").substring(0, 64);

  return `nft-cache/${sanitize(chain)}/${sanitize(contractAddress)}/${sanitize(tokenId)}.png`;
}

/**
 * Check if a cached version of an NFT image already exists in Vercel Blob.
 * Returns the blob URL if it exists, null otherwise.
 */
export async function getCachedNftImage(
  chain: string,
  contractAddress: string,
  tokenId: string
): Promise<string | null> {
  try {
    const path = getNftBlobPath(chain, contractAddress, tokenId);
    const blob = await head(path);
    return blob.url;
  } catch {
    // head() throws if the blob doesn't exist
    return null;
  }
}

/**
 * Cache an NFT image to Vercel Blob.
 * Fetches the image from the source URL and uploads it to Blob storage.
 *
 * @param sourceUrl - The original image URL (may be IPFS gateway, Arweave, etc.)
 * @param chain - The blockchain the NFT belongs to
 * @param contractAddress - The NFT contract/collection address
 * @param tokenId - The NFT token ID
 * @returns The Vercel Blob URL of the cached image
 */
export async function cacheNftImage(
  sourceUrl: string,
  chain: string,
  contractAddress: string,
  tokenId: string
): Promise<string> {
  // Check if already cached
  const existing = await getCachedNftImage(chain, contractAddress, tokenId);
  if (existing) {
    return existing;
  }

  // Fetch the source image
  const response = await fetch(sourceUrl, {
    headers: {
      Accept: "image/*",
    },
  });

  if (!response.ok) {
    throw new Error(
      `Failed to fetch image from ${sourceUrl}: ${response.status}`
    );
  }

  const contentType =
    response.headers.get("content-type") ?? "image/png";
  const imageBuffer = await response.arrayBuffer();

  // Upload to Vercel Blob
  const path = getNftBlobPath(chain, contractAddress, tokenId);
  const blob = await put(path, new Uint8Array(imageBuffer), {
    access: "public",
    contentType,
    addRandomSuffix: false,
  });

  return blob.url;
}
```

- [ ] **Step 2: Create the NFT fetch API route**

Create `src/app/api/nft/fetch/route.ts`:
```ts
import { NextRequest, NextResponse } from "next/server";
import type { Chain } from "@/types";
import { fetchNftsForAddress } from "@/lib/nft";
import { isEvmChain, EVM_CHAINS } from "@/lib/wallets";
import { resolveName } from "@/lib/nft/resolve-name";
import { isNameAddress, detectChainFromAddress } from "@/lib/wallets";

const VALID_CHAINS: Chain[] = [
  "ethereum",
  "polygon",
  "arbitrum",
  "optimism",
  "base",
  "solana",
  "bitcoin",
  "ton",
];

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    let { address, chain, cursor, fetchAllEvm } = body as {
      address: string;
      chain?: Chain;
      cursor?: string;
      fetchAllEvm?: boolean;
    };

    if (!address || typeof address !== "string") {
      return NextResponse.json(
        { error: "Missing or invalid 'address' parameter" },
        { status: 400 }
      );
    }

    const trimmedAddress = address.trim();

    // If the address is a name (ENS/SNS/TON DNS), resolve it first
    if (isNameAddress(trimmedAddress)) {
      const resolved = await resolveName(trimmedAddress);
      if (!resolved) {
        return NextResponse.json(
          { error: `Could not resolve name: ${trimmedAddress}` },
          { status: 404 }
        );
      }
      address = resolved.address;
      // Use the resolved chain if none was specified
      if (!chain) {
        chain = resolved.chain;
      }
    }

    // Auto-detect chain from address format if not specified
    if (!chain) {
      const detected = detectChainFromAddress(address);
      if (detected) {
        chain = detected.chain;
      } else {
        return NextResponse.json(
          {
            error:
              "Could not detect chain from address format. Please specify a chain.",
          },
          { status: 400 }
        );
      }
    }

    if (!VALID_CHAINS.includes(chain)) {
      return NextResponse.json(
        { error: `Invalid chain: ${chain}` },
        { status: 400 }
      );
    }

    // If fetchAllEvm is true and the address is EVM, fetch from all EVM chains
    if (fetchAllEvm && isEvmChain(chain)) {
      const results = await Promise.allSettled(
        EVM_CHAINS.map((evmChain) => fetchNftsForAddress(address, evmChain))
      );

      const allNfts = results.flatMap((result) =>
        result.status === "fulfilled" ? result.value.nfts : []
      );

      return NextResponse.json({
        nfts: allNfts,
        hasMore: false,
        cursor: undefined,
        chain,
        address,
      });
    }

    // Single chain fetch
    const result = await fetchNftsForAddress(address, chain, cursor);

    return NextResponse.json({
      ...result,
      chain,
      address,
    });
  } catch (error) {
    console.error("NFT fetch error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Internal server error during NFT fetch",
      },
      { status: 500 }
    );
  }
}
```

- [ ] **Step 3: Create the image cache API route**

Create `src/app/api/nft/cache-image/route.ts`:
```ts
import { NextRequest, NextResponse } from "next/server";
import { cacheNftImage } from "@/lib/blob-cache";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { sourceUrl, chain, contractAddress, tokenId } = body as {
      sourceUrl: string;
      chain: string;
      contractAddress: string;
      tokenId: string;
    };

    if (!sourceUrl || !chain || !contractAddress || !tokenId) {
      return NextResponse.json(
        {
          error:
            "Missing required parameters: sourceUrl, chain, contractAddress, tokenId",
        },
        { status: 400 }
      );
    }

    const cachedUrl = await cacheNftImage(
      sourceUrl,
      chain,
      contractAddress,
      tokenId
    );

    return NextResponse.json({ cachedUrl });
  } catch (error) {
    console.error("Image cache error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to cache image",
      },
      { status: 500 }
    );
  }
}
```

- [ ] **Step 4: Verify all API routes compile**

```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 5: Commit**

```bash
git add src/lib/blob-cache.ts src/app/api/nft/ src/app/api/resolve/
git commit -m "feat: add NFT fetch API route, image cache route, and Vercel Blob caching"
```

---

### Task 7: Update Providers with Wallet Context

**Files:**
- Modify: `src/components/providers.tsx`
- Modify: `src/stores/app-store.ts`
- Modify: `src/types/index.ts`

- [ ] **Step 1: Update shared types with NFT API response types**

Add the following types to the end of `src/types/index.ts`:
```ts
/** Response from the /api/nft/fetch endpoint */
export interface NftFetchResponse {
  nfts: NftItem[];
  hasMore: boolean;
  cursor?: string;
  chain: Chain;
  address: string;
  error?: string;
}

/** Response from the /api/resolve endpoint */
export interface NameResolveResponse {
  name: string;
  nameType: "ens" | "sns" | "ton_dns";
  address: string;
  chain: Chain;
  error?: string;
}

/** Response from the /api/nft/cache-image endpoint */
export interface ImageCacheResponse {
  cachedUrl: string;
  error?: string;
}

/** Filter state for the collection page */
export interface NftFilters {
  chain: Chain | "all";
  collection: string | "all";
  search: string;
}
```

- [ ] **Step 2: Update the Zustand store with filter state and NFT fetch action**

Replace the entire contents of `src/stores/app-store.ts` with:
```ts
import { create } from "zustand";
import type {
  Chain,
  NftItem,
  FaceAssignment,
  NftFilters,
  WalletConnection,
} from "@/types";

interface AppState {
  // Connected wallets
  connectedWallets: WalletConnection[];
  addWallet: (chain: Chain, address: string) => void;
  removeWallet: (address: string) => void;
  setWalletConnected: (address: string, connected: boolean) => void;

  // NFT collection
  nfts: NftItem[];
  setNfts: (nfts: NftItem[]) => void;
  addNfts: (nfts: NftItem[]) => void;
  clearNfts: () => void;
  nftsLoading: boolean;
  setNftsLoading: (loading: boolean) => void;
  nftsError: string | null;
  setNftsError: (error: string | null) => void;

  // NFT filters
  filters: NftFilters;
  setFilters: (filters: Partial<NftFilters>) => void;
  resetFilters: () => void;

  // Face assignments (for current photo session)
  faceAssignments: FaceAssignment[];
  setFaceAssignments: (assignments: FaceAssignment[]) => void;
  updateFaceAssignment: (
    faceIndex: number,
    update: Partial<FaceAssignment>
  ) => void;

  // Camera state
  capturedPhoto: string | null;
  setCapturedPhoto: (photo: string | null) => void;

  // UI state
  activeTab: "camera" | "collection" | "gallery" | "profile";
  setActiveTab: (tab: AppState["activeTab"]) => void;
}

const defaultFilters: NftFilters = {
  chain: "all",
  collection: "all",
  search: "",
};

export const useAppStore = create<AppState>((set) => ({
  // Connected wallets
  connectedWallets: [],
  addWallet: (chain, address) =>
    set((s) => {
      // Prevent duplicate wallets
      if (s.connectedWallets.some((w) => w.address === address)) {
        return s;
      }
      return {
        connectedWallets: [
          ...s.connectedWallets,
          { chain, address, connected: true },
        ],
      };
    }),
  removeWallet: (address) =>
    set((s) => ({
      connectedWallets: s.connectedWallets.filter(
        (w) => w.address !== address
      ),
    })),
  setWalletConnected: (address, connected) =>
    set((s) => ({
      connectedWallets: s.connectedWallets.map((w) =>
        w.address === address ? { ...w, connected } : w
      ),
    })),

  // NFT collection
  nfts: [],
  setNfts: (nfts) => set({ nfts }),
  addNfts: (newNfts) =>
    set((s) => {
      // Deduplicate by id
      const existingIds = new Set(s.nfts.map((n) => n.id));
      const unique = newNfts.filter((n) => !existingIds.has(n.id));
      return { nfts: [...s.nfts, ...unique] };
    }),
  clearNfts: () => set({ nfts: [] }),
  nftsLoading: false,
  setNftsLoading: (nftsLoading) => set({ nftsLoading }),
  nftsError: null,
  setNftsError: (nftsError) => set({ nftsError }),

  // NFT filters
  filters: { ...defaultFilters },
  setFilters: (partial) =>
    set((s) => ({ filters: { ...s.filters, ...partial } })),
  resetFilters: () => set({ filters: { ...defaultFilters } }),

  // Face assignments
  faceAssignments: [],
  setFaceAssignments: (faceAssignments) => set({ faceAssignments }),
  updateFaceAssignment: (faceIndex, update) =>
    set((s) => ({
      faceAssignments: s.faceAssignments.map((a) =>
        a.faceIndex === faceIndex ? { ...a, ...update } : a
      ),
    })),

  // Camera
  capturedPhoto: null,
  setCapturedPhoto: (capturedPhoto) => set({ capturedPhoto }),

  // UI
  activeTab: "camera",
  setActiveTab: (activeTab) => set({ activeTab }),
}));
```

- [ ] **Step 3: Update providers.tsx with all wallet providers**

Replace the entire contents of `src/components/providers.tsx` with:
```tsx
"use client";

import { type ReactNode, useMemo } from "react";
import { SessionProvider } from "next-auth/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WagmiProvider, type State as WagmiState } from "wagmi";
import { createAppKit } from "@reown/appkit/react";
import { wagmiAdapter, projectId, evmChains } from "@/lib/wallets/evm";
import {
  ConnectionProvider,
  WalletProvider as SolanaWalletProvider,
} from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { getSolanaWallets, solanaEndpoint } from "@/lib/wallets/solana";
import { TonConnectUIProvider } from "@tonconnect/ui-react";
import { tonConnectManifestUrl } from "@/lib/wallets/ton";

// Import Solana wallet adapter styles
import "@solana/wallet-adapter-react-ui/styles.css";

// Initialize AppKit (EVM) — must be called once at module level
if (projectId) {
  createAppKit({
    adapters: [wagmiAdapter],
    projectId,
    networks: evmChains,
    defaultNetwork: evmChains[0],
    metadata: {
      name: "NFT Face Filter",
      description: "Take photos with your NFTs as face filters",
      url: typeof window !== "undefined" ? window.location.origin : "https://nftfacefilter.app",
      icons: ["/icons/icon-192.png"],
    },
    features: {
      analytics: false,
    },
  });
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000, // 1 minute
      refetchOnWindowFocus: false,
    },
  },
});

interface ProvidersProps {
  children: ReactNode;
  wagmiInitialState?: WagmiState;
}

export function Providers({ children, wagmiInitialState }: ProvidersProps) {
  const solanaWallets = useMemo(() => getSolanaWallets(), []);

  return (
    <SessionProvider>
      <QueryClientProvider client={queryClient}>
        <WagmiProvider
          config={wagmiAdapter.wagmiConfig}
          initialState={wagmiInitialState}
        >
          <ConnectionProvider endpoint={solanaEndpoint}>
            <SolanaWalletProvider wallets={solanaWallets} autoConnect>
              <WalletModalProvider>
                <TonConnectUIProvider manifestUrl={tonConnectManifestUrl}>
                  {children}
                </TonConnectUIProvider>
              </WalletModalProvider>
            </SolanaWalletProvider>
          </ConnectionProvider>
        </WagmiProvider>
      </QueryClientProvider>
    </SessionProvider>
  );
}
```

- [ ] **Step 4: Verify everything compiles**

```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 5: Commit**

```bash
git add src/components/providers.tsx src/stores/app-store.ts src/types/index.ts
git commit -m "feat: update providers with EVM, Solana, TON wallet contexts and update store"
```

---

### Task 8: Wallet Connection UI Components

**Files:**
- Create: `src/components/wallet/chain-badge.tsx`
- Create: `src/components/wallet/address-paste-input.tsx`
- Create: `src/components/wallet/wallet-list.tsx`
- Create: `src/components/wallet/connect-wallet-dialog.tsx`

- [ ] **Step 1: Create the chain badge component**

Create `src/components/wallet/chain-badge.tsx`:
```tsx
"use client";

import { Badge } from "@/components/ui/badge";
import type { Chain } from "@/types";
import { getChainLabel, getChainColor } from "@/lib/wallets";

interface ChainBadgeProps {
  chain: Chain;
  size?: "sm" | "md";
  className?: string;
}

const chainIcons: Record<Chain, string> = {
  ethereum: "ETH",
  polygon: "MATIC",
  arbitrum: "ARB",
  optimism: "OP",
  base: "BASE",
  solana: "SOL",
  bitcoin: "BTC",
  ton: "TON",
};

export function ChainBadge({ chain, size = "sm", className }: ChainBadgeProps) {
  const color = getChainColor(chain);
  const label = getChainLabel(chain);
  const icon = chainIcons[chain];

  return (
    <Badge
      variant="outline"
      className={`gap-1.5 border-transparent ${
        size === "sm" ? "px-2 py-0.5 text-xs" : "px-3 py-1 text-sm"
      } ${className ?? ""}`}
      style={{
        backgroundColor: `${color}20`,
        color,
        borderColor: `${color}40`,
      }}
    >
      <span className="font-bold">{icon}</span>
      <span>{label}</span>
    </Badge>
  );
}
```

- [ ] **Step 2: Create the address paste input component**

Create `src/components/wallet/address-paste-input.tsx`:
```tsx
"use client";

import { useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { ChainBadge } from "./chain-badge";
import { detectChainFromAddress, isNameAddress } from "@/lib/wallets";
import { useAppStore } from "@/stores/app-store";
import type { Chain, NftFetchResponse } from "@/types";
import { toast } from "sonner";

export function AddressPasteInput() {
  const [inputValue, setInputValue] = useState("");
  const [detectedChain, setDetectedChain] = useState<Chain | null>(null);
  const [isResolving, setIsResolving] = useState(false);
  const { addWallet, addNfts, setNftsLoading, setNftsError } = useAppStore();

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setInputValue(value);

      if (value.trim().length < 3) {
        setDetectedChain(null);
        return;
      }

      const detected = detectChainFromAddress(value.trim());
      setDetectedChain(detected?.chain ?? null);
    },
    []
  );

  const handleSubmit = useCallback(async () => {
    const trimmed = inputValue.trim();
    if (!trimmed) return;

    setIsResolving(true);
    setNftsLoading(true);
    setNftsError(null);

    try {
      let resolvedAddress = trimmed;
      let chain = detectedChain;

      // If it's a name, resolve it first
      if (isNameAddress(trimmed)) {
        const resolveRes = await fetch("/api/resolve", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: trimmed }),
        });

        if (!resolveRes.ok) {
          const errorData = await resolveRes.json();
          throw new Error(errorData.error ?? "Failed to resolve name");
        }

        const resolveData = await resolveRes.json();
        resolvedAddress = resolveData.address;
        chain = resolveData.chain;
        toast.success(
          `Resolved ${trimmed} to ${resolvedAddress.slice(0, 8)}...${resolvedAddress.slice(-6)}`
        );
      }

      if (!chain) {
        throw new Error(
          "Could not detect chain. Try specifying an address in the correct format."
        );
      }

      // Add the wallet to the store
      addWallet(chain, resolvedAddress);

      // Fetch NFTs for this address
      const fetchRes = await fetch("/api/nft/fetch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          address: resolvedAddress,
          chain,
          fetchAllEvm: chain === "ethereum",
        }),
      });

      if (!fetchRes.ok) {
        const errorData = await fetchRes.json();
        throw new Error(errorData.error ?? "Failed to fetch NFTs");
      }

      const fetchData: NftFetchResponse = await fetchRes.json();
      addNfts(fetchData.nfts);

      toast.success(`Found ${fetchData.nfts.length} NFTs`);
      setInputValue("");
      setDetectedChain(null);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to load NFTs";
      setNftsError(message);
      toast.error(message);
    } finally {
      setIsResolving(false);
      setNftsLoading(false);
    }
  }, [
    inputValue,
    detectedChain,
    addWallet,
    addNfts,
    setNftsLoading,
    setNftsError,
  ]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        handleSubmit();
      }
    },
    [handleSubmit]
  );

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            value={inputValue}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder="Paste address or name (vitalik.eth, toly.sol...)"
            className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
            disabled={isResolving}
          />
          {detectedChain && (
            <div className="absolute right-2 top-1/2 -translate-y-1/2">
              <ChainBadge chain={detectedChain} size="sm" />
            </div>
          )}
        </div>
        <Button
          onClick={handleSubmit}
          disabled={!inputValue.trim() || isResolving}
          size="default"
        >
          {isResolving ? (
            <span className="flex items-center gap-2">
              <LoadingSpinner />
              Loading...
            </span>
          ) : (
            "Load NFTs"
          )}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Supports ETH, Polygon, Arbitrum, Optimism, Base, Solana, Bitcoin
        Ordinals, and TON. ENS, SNS (.sol), and TON DNS names auto-resolve.
      </p>
    </div>
  );
}

function LoadingSpinner() {
  return (
    <svg
      className="h-4 w-4 animate-spin"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
      />
    </svg>
  );
}
```

- [ ] **Step 3: Create the connected wallets list component**

Create `src/components/wallet/wallet-list.tsx`:
```tsx
"use client";

import { Button } from "@/components/ui/button";
import { ChainBadge } from "./chain-badge";
import { useAppStore } from "@/stores/app-store";

export function WalletList() {
  const { connectedWallets, removeWallet } = useAppStore();

  if (connectedWallets.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
        Connected Wallets
      </p>
      <div className="flex flex-wrap gap-2">
        {connectedWallets.map((wallet) => (
          <div
            key={wallet.address}
            className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5"
          >
            <ChainBadge chain={wallet.chain} size="sm" />
            <span className="font-mono text-xs text-foreground">
              {formatAddress(wallet.address)}
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="h-5 w-5 rounded-full text-muted-foreground hover:text-foreground"
              onClick={() => removeWallet(wallet.address)}
              aria-label={`Remove ${wallet.address}`}
            >
              <XIcon className="h-3 w-3" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}

function formatAddress(address: string): string {
  if (address.length <= 14) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function XIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}
```

- [ ] **Step 4: Create the multi-chain wallet connect dialog**

Create `src/components/wallet/connect-wallet-dialog.tsx`:
```tsx
"use client";

import { useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAppKit } from "@reown/appkit/react";
import { useAccount as useEvmAccount, useDisconnect as useEvmDisconnect } from "wagmi";
import { useWallet as useSolanaWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { useTonConnectUI, useTonAddress } from "@tonconnect/ui-react";
import { connectBitcoinWallet } from "@/lib/wallets/bitcoin";
import { evmChainIdToChain } from "@/lib/wallets/evm";
import { useAppStore } from "@/stores/app-store";
import { ChainBadge } from "./chain-badge";
import type { Chain, NftFetchResponse } from "@/types";
import { toast } from "sonner";

export function ConnectWalletDialog() {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <WalletIcon className="mr-2 h-4 w-4" />
          Connect Wallet
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Connect Wallet</DialogTitle>
        </DialogHeader>
        <Tabs defaultValue="evm" className="w-full">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="evm">EVM</TabsTrigger>
            <TabsTrigger value="solana">Solana</TabsTrigger>
            <TabsTrigger value="bitcoin">Bitcoin</TabsTrigger>
            <TabsTrigger value="ton">TON</TabsTrigger>
          </TabsList>
          <TabsContent value="evm" className="mt-4">
            <EvmConnectTab onDone={() => setOpen(false)} />
          </TabsContent>
          <TabsContent value="solana" className="mt-4">
            <SolanaConnectTab onDone={() => setOpen(false)} />
          </TabsContent>
          <TabsContent value="bitcoin" className="mt-4">
            <BitcoinConnectTab onDone={() => setOpen(false)} />
          </TabsContent>
          <TabsContent value="ton" className="mt-4">
            <TonConnectTab onDone={() => setOpen(false)} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

function EvmConnectTab({ onDone }: { onDone: () => void }) {
  const { open } = useAppKit();
  const { address, chainId, isConnected } = useEvmAccount();
  const { disconnect } = useEvmDisconnect();
  const { addWallet, addNfts, setNftsLoading } = useAppStore();

  const handleConnect = useCallback(async () => {
    await open();
  }, [open]);

  const handleFetchNfts = useCallback(async () => {
    if (!address || !chainId) return;
    const chain = evmChainIdToChain(chainId);
    if (!chain) return;

    addWallet(chain, address);
    setNftsLoading(true);

    try {
      const res = await fetch("/api/nft/fetch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          address,
          chain,
          fetchAllEvm: true,
        }),
      });

      if (res.ok) {
        const data: NftFetchResponse = await res.json();
        addNfts(data.nfts);
        toast.success(`Found ${data.nfts.length} NFTs across EVM chains`);
      }
    } catch (error) {
      toast.error("Failed to fetch EVM NFTs");
    } finally {
      setNftsLoading(false);
      onDone();
    }
  }, [address, chainId, addWallet, addNfts, setNftsLoading, onDone]);

  if (isConnected && address) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2 rounded-lg border border-border bg-card p-3">
          <ChainBadge chain={evmChainIdToChain(chainId ?? 1) ?? "ethereum"} />
          <span className="font-mono text-sm">
            {address.slice(0, 6)}...{address.slice(-4)}
          </span>
        </div>
        <div className="flex gap-2">
          <Button onClick={handleFetchNfts} className="flex-1">
            Load NFTs
          </Button>
          <Button variant="outline" onClick={() => disconnect()}>
            Disconnect
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        Connect MetaMask, Rabby, WalletConnect, or any EVM wallet to load your
        NFTs from Ethereum, Polygon, Arbitrum, Optimism, and Base.
      </p>
      <Button onClick={handleConnect} className="w-full">
        Connect EVM Wallet
      </Button>
    </div>
  );
}

function SolanaConnectTab({ onDone }: { onDone: () => void }) {
  const { publicKey, connected, disconnect } = useSolanaWallet();
  const { setVisible } = useWalletModal();
  const { addWallet, addNfts, setNftsLoading } = useAppStore();

  const handleConnect = useCallback(() => {
    setVisible(true);
  }, [setVisible]);

  const handleFetchNfts = useCallback(async () => {
    if (!publicKey) return;
    const address = publicKey.toBase58();

    addWallet("solana", address);
    setNftsLoading(true);

    try {
      const res = await fetch("/api/nft/fetch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address, chain: "solana" }),
      });

      if (res.ok) {
        const data: NftFetchResponse = await res.json();
        addNfts(data.nfts);
        toast.success(`Found ${data.nfts.length} Solana NFTs`);
      }
    } catch (error) {
      toast.error("Failed to fetch Solana NFTs");
    } finally {
      setNftsLoading(false);
      onDone();
    }
  }, [publicKey, addWallet, addNfts, setNftsLoading, onDone]);

  if (connected && publicKey) {
    const address = publicKey.toBase58();
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2 rounded-lg border border-border bg-card p-3">
          <ChainBadge chain="solana" />
          <span className="font-mono text-sm">
            {address.slice(0, 6)}...{address.slice(-4)}
          </span>
        </div>
        <div className="flex gap-2">
          <Button onClick={handleFetchNfts} className="flex-1">
            Load NFTs
          </Button>
          <Button variant="outline" onClick={() => disconnect()}>
            Disconnect
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        Connect Phantom, Solflare, or Backpack to load your Solana NFTs
        including compressed NFTs.
      </p>
      <Button onClick={handleConnect} className="w-full">
        Connect Solana Wallet
      </Button>
    </div>
  );
}

function BitcoinConnectTab({ onDone }: { onDone: () => void }) {
  const [btcAddress, setBtcAddress] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const { addWallet, addNfts, setNftsLoading } = useAppStore();

  const handleConnect = useCallback(async () => {
    setIsConnecting(true);
    try {
      const addresses = await connectBitcoinWallet();
      setBtcAddress(addresses.ordinals);
      toast.success("Bitcoin wallet connected");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to connect Bitcoin wallet"
      );
    } finally {
      setIsConnecting(false);
    }
  }, []);

  const handleFetchNfts = useCallback(async () => {
    if (!btcAddress) return;

    addWallet("bitcoin", btcAddress);
    setNftsLoading(true);

    try {
      const res = await fetch("/api/nft/fetch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: btcAddress, chain: "bitcoin" }),
      });

      if (res.ok) {
        const data: NftFetchResponse = await res.json();
        addNfts(data.nfts);
        toast.success(`Found ${data.nfts.length} Ordinals`);
      }
    } catch (error) {
      toast.error("Failed to fetch Ordinals");
    } finally {
      setNftsLoading(false);
      onDone();
    }
  }, [btcAddress, addWallet, addNfts, setNftsLoading, onDone]);

  if (btcAddress) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2 rounded-lg border border-border bg-card p-3">
          <ChainBadge chain="bitcoin" />
          <span className="font-mono text-sm">
            {btcAddress.slice(0, 8)}...{btcAddress.slice(-6)}
          </span>
        </div>
        <div className="flex gap-2">
          <Button onClick={handleFetchNfts} className="flex-1">
            Load Ordinals
          </Button>
          <Button variant="outline" onClick={() => setBtcAddress(null)}>
            Disconnect
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        Connect Xverse or Unisat to load your Bitcoin Ordinals / Inscriptions.
      </p>
      <Button
        onClick={handleConnect}
        disabled={isConnecting}
        className="w-full"
      >
        {isConnecting ? "Connecting..." : "Connect Bitcoin Wallet"}
      </Button>
    </div>
  );
}

function TonConnectTab({ onDone }: { onDone: () => void }) {
  const [tonConnectUI] = useTonConnectUI();
  const tonAddress = useTonAddress();
  const { addWallet, addNfts, setNftsLoading } = useAppStore();

  const handleConnect = useCallback(async () => {
    try {
      await tonConnectUI.openModal();
    } catch (error) {
      toast.error("Failed to open TON Connect modal");
    }
  }, [tonConnectUI]);

  const handleDisconnect = useCallback(async () => {
    try {
      await tonConnectUI.disconnect();
    } catch {
      // Ignore disconnect errors
    }
  }, [tonConnectUI]);

  const handleFetchNfts = useCallback(async () => {
    if (!tonAddress) return;

    addWallet("ton", tonAddress);
    setNftsLoading(true);

    try {
      const res = await fetch("/api/nft/fetch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: tonAddress, chain: "ton" }),
      });

      if (res.ok) {
        const data: NftFetchResponse = await res.json();
        addNfts(data.nfts);
        toast.success(`Found ${data.nfts.length} TON NFTs`);
      }
    } catch (error) {
      toast.error("Failed to fetch TON NFTs");
    } finally {
      setNftsLoading(false);
      onDone();
    }
  }, [tonAddress, addWallet, addNfts, setNftsLoading, onDone]);

  if (tonAddress) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2 rounded-lg border border-border bg-card p-3">
          <ChainBadge chain="ton" />
          <span className="font-mono text-sm">
            {tonAddress.slice(0, 6)}...{tonAddress.slice(-4)}
          </span>
        </div>
        <div className="flex gap-2">
          <Button onClick={handleFetchNfts} className="flex-1">
            Load NFTs
          </Button>
          <Button variant="outline" onClick={handleDisconnect}>
            Disconnect
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        Connect Tonkeeper, MyTonWallet, or any TON Connect 2.0 compatible wallet
        to load your TON NFTs.
      </p>
      <Button onClick={handleConnect} className="w-full">
        Connect TON Wallet
      </Button>
    </div>
  );
}

function WalletIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
      <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
    </svg>
  );
}
```

- [ ] **Step 5: Verify wallet components compile**

```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 6: Commit**

```bash
git add src/components/wallet/
git commit -m "feat: add wallet connection UI with multi-chain dialog and address paste"
```

---

### Task 9: NFT Collection Grid UI Components

**Files:**
- Create: `src/components/collection/nft-card.tsx`
- Create: `src/components/collection/collection-filters.tsx`
- Create: `src/components/collection/collection-header.tsx`
- Create: `src/components/collection/nft-grid.tsx`

- [ ] **Step 1: Create the NFT card component**

Create `src/components/collection/nft-card.tsx`:
```tsx
"use client";

import { useState, useCallback } from "react";
import Image from "next/image";
import { Card } from "@/components/ui/card";
import { ChainBadge } from "@/components/wallet/chain-badge";
import type { NftItem } from "@/types";

interface NftCardProps {
  nft: NftItem;
  isSelected?: boolean;
  onSelect?: (nft: NftItem) => void;
}

export function NftCard({ nft, isSelected, onSelect }: NftCardProps) {
  const [imageError, setImageError] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);

  const handleClick = useCallback(() => {
    onSelect?.(nft);
  }, [nft, onSelect]);

  return (
    <Card
      className={`group relative cursor-pointer overflow-hidden transition-all hover:ring-2 hover:ring-primary/50 ${
        isSelected ? "ring-2 ring-primary" : ""
      }`}
      onClick={handleClick}
    >
      {/* Image container with 1:1 aspect ratio */}
      <div className="relative aspect-square w-full bg-card">
        {!imageLoaded && !imageError && (
          <div className="absolute inset-0 animate-pulse bg-muted" />
        )}

        {imageError ? (
          <div className="flex h-full w-full items-center justify-center bg-muted">
            <BrokenImageIcon className="h-8 w-8 text-muted-foreground" />
          </div>
        ) : (
          <Image
            src={nft.imageUrl}
            alt={nft.name}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className={`object-cover transition-opacity ${
              imageLoaded ? "opacity-100" : "opacity-0"
            }`}
            onLoad={() => setImageLoaded(true)}
            onError={() => setImageError(true)}
            unoptimized
          />
        )}

        {/* Chain badge overlay */}
        <div className="absolute left-1.5 top-1.5">
          <ChainBadge chain={nft.chain} size="sm" />
        </div>

        {/* Selected checkmark */}
        {isSelected && (
          <div className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-primary">
            <CheckIcon className="h-4 w-4 text-primary-foreground" />
          </div>
        )}

        {/* Prepared badge */}
        {nft.preparedImageUrl && (
          <div className="absolute bottom-1.5 right-1.5 rounded-full bg-accent px-2 py-0.5 text-[10px] font-medium text-accent-foreground">
            Edited
          </div>
        )}
      </div>

      {/* Info section */}
      <div className="p-2">
        <p className="truncate text-xs font-medium leading-tight">
          {nft.name}
        </p>
        <p className="truncate text-[10px] text-muted-foreground">
          {nft.collection}
        </p>
      </div>
    </Card>
  );
}

function BrokenImageIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M10.3 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10l-3.1-3.1a2 2 0 0 0-2.814.014L6 21" />
      <path d="m2 2 20 20" />
      <circle cx="9" cy="9" r="2" />
    </svg>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}
```

- [ ] **Step 2: Create the collection filters component**

Create `src/components/collection/collection-filters.tsx`:
```tsx
"use client";

import { useMemo } from "react";
import { useAppStore } from "@/stores/app-store";
import { getUniqueCollections } from "@/lib/nft/normalize";
import type { Chain } from "@/types";
import { getChainLabel } from "@/lib/wallets";

const ALL_CHAINS: Chain[] = [
  "ethereum",
  "polygon",
  "arbitrum",
  "optimism",
  "base",
  "solana",
  "bitcoin",
  "ton",
];

export function CollectionFilters() {
  const { nfts, filters, setFilters } = useAppStore();

  const collections = useMemo(() => getUniqueCollections(nfts), [nfts]);

  // Only show chains that have NFTs
  const chainsWithNfts = useMemo(() => {
    const chainsSet = new Set(nfts.map((n) => n.chain));
    return ALL_CHAINS.filter((c) => chainsSet.has(c));
  }, [nfts]);

  return (
    <div className="flex flex-col gap-3">
      {/* Search input */}
      <div className="relative">
        <SearchIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          value={filters.search}
          onChange={(e) => setFilters({ search: e.target.value })}
          placeholder="Search NFTs..."
          className="h-9 w-full rounded-md border border-border bg-background pl-9 pr-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
        />
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {/* Chain filter pills */}
        <FilterPill
          label="All Chains"
          isActive={filters.chain === "all"}
          onClick={() => setFilters({ chain: "all" })}
        />
        {chainsWithNfts.map((chain) => (
          <FilterPill
            key={chain}
            label={getChainLabel(chain)}
            isActive={filters.chain === chain}
            onClick={() =>
              setFilters({ chain: filters.chain === chain ? "all" : chain })
            }
          />
        ))}
      </div>

      {/* Collection filter dropdown */}
      {collections.length > 1 && (
        <select
          value={filters.collection}
          onChange={(e) => setFilters({ collection: e.target.value })}
          className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
        >
          <option value="all">All Collections ({collections.length})</option>
          {collections.map((col) => (
            <option key={col} value={col}>
              {col}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

function FilterPill({
  label,
  isActive,
  onClick,
}: {
  label: string;
  isActive: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
        isActive
          ? "bg-primary text-primary-foreground"
          : "bg-card text-muted-foreground hover:bg-card/80 hover:text-foreground"
      }`}
    >
      {label}
    </button>
  );
}

function SearchIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}
```

- [ ] **Step 3: Create the collection header component**

Create `src/components/collection/collection-header.tsx`:
```tsx
"use client";

import { ConnectWalletDialog } from "@/components/wallet/connect-wallet-dialog";
import { WalletList } from "@/components/wallet/wallet-list";
import { AddressPasteInput } from "@/components/wallet/address-paste-input";

export function CollectionHeader() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">NFT Collection</h1>
        <ConnectWalletDialog />
      </div>
      <AddressPasteInput />
      <WalletList />
    </div>
  );
}
```

- [ ] **Step 4: Create the NFT grid component**

Create `src/components/collection/nft-grid.tsx`:
```tsx
"use client";

import { useMemo } from "react";
import { useAppStore } from "@/stores/app-store";
import { NftCard } from "./nft-card";
import type { NftItem } from "@/types";

interface NftGridProps {
  onSelectNft?: (nft: NftItem) => void;
  selectedNftId?: string;
}

export function NftGrid({ onSelectNft, selectedNftId }: NftGridProps) {
  const { nfts, nftsLoading, nftsError, filters } = useAppStore();

  const filteredNfts = useMemo(() => {
    let result = nfts;

    // Filter by chain
    if (filters.chain !== "all") {
      result = result.filter((nft) => nft.chain === filters.chain);
    }

    // Filter by collection
    if (filters.collection !== "all") {
      result = result.filter((nft) => nft.collection === filters.collection);
    }

    // Filter by search query
    if (filters.search.trim()) {
      const query = filters.search.trim().toLowerCase();
      result = result.filter(
        (nft) =>
          nft.name.toLowerCase().includes(query) ||
          nft.collection.toLowerCase().includes(query) ||
          nft.contractAddress.toLowerCase().includes(query)
      );
    }

    return result;
  }, [nfts, filters]);

  if (nftsLoading && nfts.length === 0) {
    return <NftGridSkeleton />;
  }

  if (nftsError && nfts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <ErrorIcon className="mb-3 h-10 w-10 text-red-400" />
        <p className="text-sm font-medium text-foreground">
          Failed to load NFTs
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{nftsError}</p>
      </div>
    );
  }

  if (nfts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <EmptyIcon className="mb-3 h-10 w-10 text-muted-foreground" />
        <p className="text-sm font-medium text-foreground">No NFTs yet</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Connect a wallet or paste an address to load your NFTs
        </p>
      </div>
    );
  }

  if (filteredNfts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <SearchEmptyIcon className="mb-3 h-10 w-10 text-muted-foreground" />
        <p className="text-sm font-medium text-foreground">
          No NFTs match your filters
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Try adjusting your search or filter criteria
        </p>
      </div>
    );
  }

  return (
    <div>
      <p className="mb-3 text-xs text-muted-foreground">
        {filteredNfts.length} NFT{filteredNfts.length !== 1 ? "s" : ""}
        {filters.chain !== "all" || filters.collection !== "all" || filters.search
          ? " (filtered)"
          : ""}
        {nftsLoading ? " — loading more..." : ""}
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {filteredNfts.map((nft) => (
          <NftCard
            key={nft.id}
            nft={nft}
            isSelected={selectedNftId === nft.id}
            onSelect={onSelectNft}
          />
        ))}
      </div>
    </div>
  );
}

function NftGridSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
      {Array.from({ length: 12 }).map((_, i) => (
        <div key={i} className="overflow-hidden rounded-lg border border-border">
          <div className="aspect-square animate-pulse bg-muted" />
          <div className="space-y-1.5 p-2">
            <div className="h-3 w-3/4 animate-pulse rounded bg-muted" />
            <div className="h-2.5 w-1/2 animate-pulse rounded bg-muted" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ErrorIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="12" cy="12" r="10" />
      <path d="m15 9-6 6" />
      <path d="m9 9 6 6" />
    </svg>
  );
}

function EmptyIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
      <circle cx="9" cy="9" r="2" />
      <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
    </svg>
  );
}

function SearchEmptyIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
      <path d="M8 11h6" />
    </svg>
  );
}
```

- [ ] **Step 5: Verify collection components compile**

```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 6: Commit**

```bash
git add src/components/collection/
git commit -m "feat: add NFT collection grid, card, filters, and header components"
```

---

### Task 10: Update Collection Page

**Files:**
- Modify: `src/app/collection/page.tsx`

- [ ] **Step 1: Replace the collection page stub with the full implementation**

Replace the entire contents of `src/app/collection/page.tsx` with:
```tsx
"use client";

import { CollectionHeader } from "@/components/collection/collection-header";
import { CollectionFilters } from "@/components/collection/collection-filters";
import { NftGrid } from "@/components/collection/nft-grid";
import { useAppStore } from "@/stores/app-store";

export default function CollectionPage() {
  const nfts = useAppStore((s) => s.nfts);

  return (
    <div className="flex flex-col gap-4 p-4">
      <CollectionHeader />
      {nfts.length > 0 && <CollectionFilters />}
      <NftGrid />
    </div>
  );
}
```

- [ ] **Step 2: Verify the page compiles**

```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 3: Verify the page renders**

```bash
npm run dev
```

Navigate to `http://localhost:3000/collection`.

Expected: Page shows the collection header with "NFT Collection" title, a "Connect Wallet" button, an address paste input with auto-detection hint text, and an empty state message ("No NFTs yet. Connect a wallet or paste an address to load your NFTs"). After pasting a valid address and clicking "Load NFTs", the grid should populate with NFT cards showing images, names, collection names, and chain badges.

- [ ] **Step 4: Commit**

```bash
git add src/app/collection/page.tsx
git commit -m "feat: implement collection page with wallet connect, paste, and NFT grid"
```

---

### Task 11: Update Database Schema for NFT Cache Tracking

**Files:**
- Modify: `src/lib/db/schema.ts`

- [ ] **Step 1: Add the nft_cache table to the database schema**

Add the following table definition to the end of `src/lib/db/schema.ts` (before the type exports section):
```ts
export const nftCache = pgTable("nft_cache", {
  id: uuid("id").defaultRandom().primaryKey(),
  chain: chainEnum("chain").notNull(),
  contractAddress: text("contract_address").notNull(),
  tokenId: text("token_id").notNull(),
  name: text("name"),
  collection: text("collection"),
  originalImageUrl: text("original_image_url").notNull(),
  cachedImageUrl: text("cached_image_url"),
  metadata: text("metadata"), // JSON string of additional metadata
  lastFetched: timestamp("last_fetched").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
```

Add the type export alongside the existing ones:
```ts
export type NftCacheEntry = typeof nftCache.$inferSelect;
export type NewNftCacheEntry = typeof nftCache.$inferInsert;
```

- [ ] **Step 2: Generate a new migration**

```bash
npx drizzle-kit generate
```

Expected: A new migration SQL file created in `drizzle/` that adds the `nft_cache` table.

- [ ] **Step 3: Verify schema compiles**

```bash
npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 4: Commit**

```bash
git add src/lib/db/schema.ts drizzle/
git commit -m "feat: add nft_cache table to database schema for image cache tracking"
```

---

### Task 12: Full Build Verification

**Files:** None (verification only)

- [ ] **Step 1: Run type check**

```bash
npx tsc --noEmit
```

Expected: No type errors across the entire project.

- [ ] **Step 2: Run linter**

```bash
npm run lint
```

Expected: No lint errors (minor warnings acceptable).

- [ ] **Step 3: Run production build**

```bash
npm run build
```

Expected: Build succeeds. All pages compile. API routes are bundled. No build errors related to wallet providers, NFT fetchers, or UI components.

- [ ] **Step 4: Verify collection page functionality**

```bash
npm run dev
```

Manual verification checklist:
- Navigate to `/collection` — empty state displays correctly
- Paste `0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045` (vitalik.eth address) — chain auto-detects as Ethereum, badge appears
- Paste `vitalik.eth` — detects as ENS name, chain badge shows Ethereum
- Paste `toly.sol` — detects as SNS name, chain badge shows Solana
- Click "Connect Wallet" — dialog opens with EVM/Solana/Bitcoin/TON tabs
- Each tab shows descriptive text and a connect button
- Filter pills appear after NFTs load
- Search input filters NFTs by name/collection
- Chain pills filter by blockchain
- Collection dropdown filters by collection name
- NFT cards show image, name, collection, and chain badge
- Cards with loading images show skeleton/shimmer
- Broken image URLs show fallback icon

- [ ] **Step 5: Fix any issues found**

Address any build errors, type errors, lint issues, or rendering problems. Re-run all checks after fixing.

- [ ] **Step 6: Final commit**

```bash
git add -A
git commit -m "fix: resolve build and lint issues from Plan 2 implementation"
```

Only commit if there were actual fixes needed. Skip if everything passed clean.
