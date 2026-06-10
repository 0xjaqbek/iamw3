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
      setDetectedChain(detected);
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
