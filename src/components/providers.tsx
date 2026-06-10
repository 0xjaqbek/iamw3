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
