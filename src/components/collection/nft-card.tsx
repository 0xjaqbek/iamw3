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
            className={`object-cover transition-opacity ${imageLoaded ? "opacity-100" : "opacity-0"}`}
            onLoad={() => setImageLoaded(true)}
            onError={() => setImageError(true)}
            unoptimized
          />
        )}
        <div className="absolute left-1.5 top-1.5">
          <ChainBadge chain={nft.chain} size="sm" />
        </div>
        {isSelected && (
          <div className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-primary">
            <CheckIcon className="h-4 w-4 text-primary-foreground" />
          </div>
        )}
        {nft.preparedImageUrl && (
          <div className="absolute bottom-1.5 right-1.5 rounded-full bg-accent px-2 py-0.5 text-[10px] font-medium text-accent-foreground">
            Edited
          </div>
        )}
      </div>
      <div className="p-2">
        <p className="truncate text-xs font-medium leading-tight">{nft.name}</p>
        <p className="truncate text-[10px] text-muted-foreground">{nft.collection}</p>
      </div>
    </Card>
  );
}

function BrokenImageIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M10.3 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10l-3.1-3.1a2 2 0 0 0-2.814.014L6 21" />
      <path d="m2 2 20 20" />
      <circle cx="9" cy="9" r="2" />
    </svg>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}
