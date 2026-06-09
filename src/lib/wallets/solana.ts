import { WalletAdapterNetwork } from "@solana/wallet-adapter-base";
import { PhantomWalletAdapter, SolflareWalletAdapter } from "@solana/wallet-adapter-wallets";
import { Connection, clusterApiUrl } from "@solana/web3.js";

export const solanaNetwork = WalletAdapterNetwork.Mainnet;

export const solanaEndpoint =
  process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? clusterApiUrl(solanaNetwork);

export const solanaConnection = new Connection(solanaEndpoint, "confirmed");

export function getSolanaWallets() {
  return [new PhantomWalletAdapter(), new SolflareWalletAdapter()];
}
