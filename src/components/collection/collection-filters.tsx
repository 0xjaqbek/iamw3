"use client";

import { useMemo } from "react";
import { useAppStore } from "@/stores/app-store";
import { getUniqueCollections } from "@/lib/nft/normalize";
import type { Chain } from "@/types";
import { getChainLabel } from "@/lib/wallets";

const ALL_CHAINS: Chain[] = ["ethereum", "polygon", "arbitrum", "optimism", "base", "solana", "bitcoin", "ton"];

export function CollectionFilters() {
  const { nfts, filters, setFilters } = useAppStore();
  const collections = useMemo(() => getUniqueCollections(nfts), [nfts]);
  const chainsWithNfts = useMemo(() => {
    const chainsSet = new Set(nfts.map((n) => n.chain));
    return ALL_CHAINS.filter((c) => chainsSet.has(c));
  }, [nfts]);

  return (
    <div className="flex flex-col gap-3">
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
        <FilterPill label="All Chains" isActive={filters.chain === "all"} onClick={() => setFilters({ chain: "all" })} />
        {chainsWithNfts.map((chain) => (
          <FilterPill
            key={chain}
            label={getChainLabel(chain)}
            isActive={filters.chain === chain}
            onClick={() => setFilters({ chain: filters.chain === chain ? "all" : chain })}
          />
        ))}
      </div>
      {collections.length > 1 && (
        <select
          value={filters.collection}
          onChange={(e) => setFilters({ collection: e.target.value })}
          className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
        >
          <option value="all">All Collections ({collections.length})</option>
          {collections.map((col) => (
            <option key={col} value={col}>{col}</option>
          ))}
        </select>
      )}
    </div>
  );
}

function FilterPill({ label, isActive, onClick }: { label: string; isActive: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
        isActive ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-card/80 hover:text-foreground"
      }`}
    >
      {label}
    </button>
  );
}

function SearchIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}
