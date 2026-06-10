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
import {
  useAccount as useEvmAccount,
  useDisconnect as useEvmDisconnect,
} from "wagmi";
import { useWallet as useSolanaWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { useTonConnectUI, useTonAddress } from "@tonconnect/ui-react";
import { connectBitcoinWallet } from "@/lib/wallets/bitcoin";
import { useAppStore } from "@/stores/app-store";
import { ChainBadge } from "./chain-badge";
import type { Chain, NftFetchResponse } from "@/types";
import { toast } from "sonner";

function evmChainIdToAppChain(chainId: number): Chain | null {
  const map: Record<number, Chain> = {
    1: "ethereum",
    137: "polygon",
    42161: "arbitrum",
    10: "optimism",
    8453: "base",
  };
  return map[chainId] ?? null;
}

export function ConnectWalletDialog() {
  const [open, setOpen] = useState(false);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => setOpen(nextOpen)}
    >
      <DialogTrigger
        render={
          <Button variant="outline" size="sm">
            <WalletIcon className="mr-2 h-4 w-4" />
            Connect Wallet
          </Button>
        }
      />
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
    const chain = evmChainIdToAppChain(chainId);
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
    } catch {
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
          <ChainBadge
            chain={evmChainIdToAppChain(chainId ?? 1) ?? "ethereum"}
          />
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
    } catch {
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
      setBtcAddress(addresses.ordinalsAddress);
      toast.success("Bitcoin wallet connected");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to connect Bitcoin wallet"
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
    } catch {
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
    } catch {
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
    } catch {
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
