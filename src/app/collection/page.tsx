"use client";

import { CollectionHeader } from "@/components/collection/collection-header";
import { CollectionFilters } from "@/components/collection/collection-filters";
import { NftGrid } from "@/components/collection/nft-grid";
import { useAppStore } from "@/stores/app-store";

export default function CollectionPage() {
  const nfts = useAppStore((s) => s.nfts);

  return (
    <div className="flex flex-col gap-4 p-4">
      <CollectionHeader />
      {nfts.length > 0 && <CollectionFilters />}
      <NftGrid />
    </div>
  );
}
