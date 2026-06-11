"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAppStore } from "@/stores/app-store";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getPreparedNftIds } from "@/lib/editor/indexeddb";
import type { NftItem } from "@/types";

export default function CollectionPage() {
  const router = useRouter();
  const nfts = useAppStore((s) => s.nfts);
  const nftsLoading = useAppStore((s) => s.nftsLoading);
  const [preparedIds, setPreparedIds] = useState<Set<string>>(new Set());

  // Load prepared NFT ids from IndexedDB
  useEffect(() => {
    const loadPreparedIds = async () => {
      try {
        const ids = await getPreparedNftIds();
        setPreparedIds(new Set(ids));
      } catch (error) {
        console.error("Failed to load prepared NFT ids:", error);
      }
    };

    loadPreparedIds();
  }, []);

  const handleEditNft = (nft: NftItem) => {
    router.push(`/editor?nftId=${encodeURIComponent(nft.id)}`);
  };

  // Empty state
  if (!nftsLoading && nfts.length === 0) {
    return (
      <div className="flex min-h-[calc(100vh-7.5rem)] flex-col items-center justify-center p-4">
        <div className="rounded-2xl border border-dashed border-border p-12 text-center">
          <p className="text-lg font-medium">No NFTs Found</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Connect a wallet or paste an address to load your NFT collection.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold">NFT Collection</h1>
        <span className="text-sm text-muted-foreground">
          {nfts.length} NFTs
        </span>
      </div>

      {nftsLoading && (
        <div className="flex items-center gap-2 rounded-lg bg-card p-3">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <span className="text-sm text-muted-foreground">
            Loading NFTs...
          </span>
        </div>
      )}

      {/* NFT grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {nfts.map((nft) => {
          const isPrepared = preparedIds.has(nft.id);

          return (
            <div
              key={nft.id}
              className="group relative overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-muted-foreground"
            >
              {/* NFT image */}
              <div className="relative aspect-square overflow-hidden">
                <img
                  src={nft.preparedImageUrl || nft.imageUrl}
                  alt={nft.name}
                  className="h-full w-full object-cover transition-transform group-hover:scale-105"
                  loading="lazy"
                />

                {/* Prepared badge */}
                {isPrepared && (
                  <div className="absolute left-2 top-2">
                    <Badge
                      variant="secondary"
                      className="bg-green-600/90 text-white text-[10px] px-1.5 py-0.5"
                    >
                      <CheckIcon className="mr-0.5 h-3 w-3" />
                      Prepared
                    </Badge>
                  </div>
                )}

                {/* Chain badge */}
                <div className="absolute right-2 top-2">
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0.5">
                    {nft.chain}
                  </Badge>
                </div>
              </div>

              {/* NFT info */}
              <div className="p-2">
                <p className="truncate text-xs font-medium">{nft.name}</p>
                <p className="truncate text-[10px] text-muted-foreground">
                  {nft.collection}
                </p>
              </div>

              {/* Hover overlay with edit button */}
              <div className="absolute inset-0 flex items-center justify-center bg-black/60 opacity-0 transition-opacity group-hover:opacity-100">
                <Button
                  size="sm"
                  onClick={() => handleEditNft(nft)}
                >
                  <EditIcon className="mr-1.5 h-4 w-4" />
                  Edit
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function EditIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
      <path d="m15 5 4 4" />
    </svg>
  );
}
