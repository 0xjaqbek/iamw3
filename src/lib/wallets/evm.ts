import { WagmiAdapter } from "@reown/appkit-adapter-wagmi";
import { mainnet, polygon, arbitrum, optimism, base } from "viem/chains";
import { cookieStorage, createStorage, http } from "wagmi";
import type { Chain } from "viem";
import type { AppKitNetwork } from "@reown/appkit/networks";

export const projectId =
  process.env.NEXT_PUBLIC_REOWN_PROJECT_ID ?? "your-reown-project-id";

export const evmChains: [AppKitNetwork, ...AppKitNetwork[]] = [
  mainnet,
  polygon,
  arbitrum,
  optimism,
  base,
];

export const wagmiAdapter = new WagmiAdapter({
  storage: createStorage({
    storage: cookieStorage,
  }),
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

// Map EVM chain name to chain ID
export function evmChainIdToChain(chainId: number): Chain | undefined {
  const map: Record<number, Chain> = {
    [mainnet.id]: mainnet,
    [polygon.id]: polygon,
    [arbitrum.id]: arbitrum,
    [optimism.id]: optimism,
    [base.id]: base,
  };
  return map[chainId];
}

// Map viem chain to EVM chain ID
export function chainToEvmChainId(chain: Chain): number {
  return chain.id;
}
