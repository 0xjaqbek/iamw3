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
    if (filters.chain !== "all") {
      result = result.filter((nft) => nft.chain === filters.chain);
    }
    if (filters.collection !== "all") {
      result = result.filter((nft) => nft.collection === filters.collection);
    }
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

  if (nftsLoading && nfts.length === 0) return <NftGridSkeleton />;

  if (nftsError && nfts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <ErrorIcon className="mb-3 h-10 w-10 text-red-400" />
        <p className="text-sm font-medium text-foreground">Failed to load NFTs</p>
        <p className="mt-1 text-xs text-muted-foreground">{nftsError}</p>
      </div>
    );
  }

  if (nfts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <EmptyIcon className="mb-3 h-10 w-10 text-muted-foreground" />
        <p className="text-sm font-medium text-foreground">No NFTs yet</p>
        <p className="mt-1 text-xs text-muted-foreground">Connect a wallet or paste an address to load your NFTs</p>
      </div>
    );
  }

  if (filteredNfts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <SearchEmptyIcon className="mb-3 h-10 w-10 text-muted-foreground" />
        <p className="text-sm font-medium text-foreground">No NFTs match your filters</p>
        <p className="mt-1 text-xs text-muted-foreground">Try adjusting your search or filter criteria</p>
      </div>
    );
  }

  return (
    <div>
      <p className="mb-3 text-xs text-muted-foreground">
        {filteredNfts.length} NFT{filteredNfts.length !== 1 ? "s" : ""}
        {filters.chain !== "all" || filters.collection !== "all" || filters.search ? " (filtered)" : ""}
        {nftsLoading ? " — loading more..." : ""}
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {filteredNfts.map((nft) => (
          <NftCard key={nft.id} nft={nft} isSelected={selectedNftId === nft.id} onSelect={onSelectNft} />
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
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="12" cy="12" r="10" />
      <path d="m15 9-6 6" />
      <path d="m9 9 6 6" />
    </svg>
  );
}

function EmptyIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
      <circle cx="9" cy="9" r="2" />
      <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
    </svg>
  );
}

function SearchEmptyIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
      <path d="M8 11h6" />
    </svg>
  );
}
