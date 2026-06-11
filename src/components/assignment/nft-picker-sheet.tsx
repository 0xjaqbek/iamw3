"use client";

import { useState, useMemo } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { useAppStore } from "@/stores/app-store";
import type { NftItem, Chain } from "@/types";

interface NftPickerSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectNft: (nft: NftItem) => void;
  currentNftId?: string;
  faceLabel: string;
}

const CHAIN_LABELS: Record<Chain, string> = {
  ethereum: "ETH",
  polygon: "POLY",
  arbitrum: "ARB",
  optimism: "OP",
  base: "BASE",
  solana: "SOL",
  bitcoin: "BTC",
  ton: "TON",
};

const CHAIN_COLORS: Record<Chain, string> = {
  ethereum: "bg-blue-600",
  polygon: "bg-purple-600",
  arbitrum: "bg-sky-600",
  optimism: "bg-red-600",
  base: "bg-blue-500",
  solana: "bg-green-500",
  bitcoin: "bg-orange-500",
  ton: "bg-cyan-500",
};

export function NftPickerSheet({
  open,
  onOpenChange,
  onSelectNft,
  currentNftId,
  faceLabel,
}: NftPickerSheetProps) {
  const nfts = useAppStore((s) => s.nfts);
  const nftsLoading = useAppStore((s) => s.nftsLoading);

  const [searchQuery, setSearchQuery] = useState("");
  const [chainFilter, setChainFilter] = useState<Chain | "all">("all");

  const filteredNfts = useMemo(() => {
    let result = nfts;

    if (chainFilter !== "all") {
      result = result.filter((nft) => nft.chain === chainFilter);
    }

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (nft) =>
          nft.name.toLowerCase().includes(query) ||
          nft.collection.toLowerCase().includes(query)
      );
    }

    return result;
  }, [nfts, chainFilter, searchQuery]);

  // Collect unique chains from the user's NFTs
  const availableChains = useMemo(() => {
    const chains = new Set(nfts.map((nft) => nft.chain));
    return Array.from(chains) as Chain[];
  }, [nfts]);

  function handleSelect(nft: NftItem) {
    onSelectNft(nft);
    onOpenChange(false);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="h-[75vh] rounded-t-2xl">
        <SheetHeader className="pb-2">
          <SheetTitle>Pick NFT for {faceLabel}</SheetTitle>
        </SheetHeader>

        {/* Search input */}
        <div className="px-1 pb-3">
          <input
            type="text"
            placeholder="Search by name or collection..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        {/* Chain filter chips */}
        {availableChains.length > 1 && (
          <div className="flex gap-2 overflow-x-auto px-1 pb-3">
            <button
              onClick={() => setChainFilter("all")}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                chainFilter === "all"
                  ? "bg-primary text-primary-foreground"
                  : "bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              All
            </button>
            {availableChains.map((chain) => (
              <button
                key={chain}
                onClick={() => setChainFilter(chain)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  chainFilter === chain
                    ? "bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {CHAIN_LABELS[chain]}
              </button>
            ))}
          </div>
        )}

        {/* NFT grid */}
        <div className="flex-1 overflow-y-auto px-1">
          {nftsLoading ? (
            <div className="flex flex-col items-center justify-center py-12">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              <p className="mt-3 text-sm text-muted-foreground">Loading NFTs...</p>
            </div>
          ) : filteredNfts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12">
              <p className="text-sm text-muted-foreground">
                {nfts.length === 0
                  ? "No NFTs found. Connect a wallet or paste an address in the Collection tab."
                  : "No NFTs match your search."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2 pb-4">
              {filteredNfts.map((nft) => {
                const isSelected = nft.id === currentNftId;
                const imageUrl = nft.preparedImageUrl || nft.imageUrl;

                return (
                  <button
                    key={nft.id}
                    onClick={() => handleSelect(nft)}
                    className={`group relative aspect-square overflow-hidden rounded-xl border-2 transition-all ${
                      isSelected
                        ? "border-primary ring-2 ring-primary/30"
                        : "border-transparent hover:border-border"
                    }`}
                  >
                    <img
                      src={imageUrl}
                      alt={nft.name}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />

                    {/* Prepared badge */}
                    {nft.preparedImageUrl && (
                      <div className="absolute left-1 top-1">
                        <Badge variant="secondary" className="px-1 py-0 text-[10px]">
                          Edited
                        </Badge>
                      </div>
                    )}

                    {/* Chain badge */}
                    <div className="absolute right-1 top-1">
                      <span
                        className={`inline-block rounded px-1 py-0.5 text-[9px] font-bold text-white ${CHAIN_COLORS[nft.chain]}`}
                      >
                        {CHAIN_LABELS[nft.chain]}
                      </span>
                    </div>

                    {/* Name overlay on hover/focus */}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-1.5 pb-1.5 pt-4 opacity-0 transition-opacity group-hover:opacity-100 group-focus:opacity-100">
                      <p className="truncate text-xs font-medium text-white">
                        {nft.name}
                      </p>
                      <p className="truncate text-[10px] text-white/70">
                        {nft.collection}
                      </p>
                    </div>

                    {/* Selected check */}
                    {isSelected && (
                      <div className="absolute inset-0 flex items-center justify-center bg-primary/20">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary">
                          <CheckIcon className="h-5 w-5 text-primary-foreground" />
                        </div>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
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
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}
