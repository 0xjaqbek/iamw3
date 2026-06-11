"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useAppStore } from "@/stores/app-store";
import { NftEditor } from "@/components/editor/nft-editor";
import { Button } from "@/components/ui/button";
import type { NftItem } from "@/types";

function EditorContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const nftId = searchParams.get("nftId");
  const nfts = useAppStore((s) => s.nfts);
  const [nft, setNft] = useState<NftItem | null>(null);
  const [isPremium, setIsPremium] = useState(false);

  useEffect(() => {
    if (!nftId) return;

    const found = nfts.find((n) => n.id === nftId);
    if (found) {
      setNft(found);
    }
  }, [nftId, nfts]);

  useEffect(() => {
    setIsPremium(false);
  }, []);

  if (!nftId) {
    return (
      <div className="flex min-h-[calc(100vh-7.5rem)] flex-col items-center justify-center gap-4 p-4">
        <div className="rounded-2xl border border-dashed border-border p-12 text-center">
          <p className="text-lg font-medium">No NFT Selected</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Select an NFT from your collection to edit it.
          </p>
          <Button
            className="mt-4"
            onClick={() => router.push("/collection")}
          >
            Go to Collection
          </Button>
        </div>
      </div>
    );
  }

  if (!nft) {
    return (
      <div className="flex min-h-[calc(100vh-7.5rem)] flex-col items-center justify-center gap-4 p-4">
        <div className="rounded-2xl border border-dashed border-border p-12 text-center">
          <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-lg font-medium">Loading NFT...</p>
          <p className="mt-1 text-sm text-muted-foreground">
            If this takes too long, the NFT may not be in your collection yet.
          </p>
          <Button
            variant="outline"
            className="mt-4"
            onClick={() => router.push("/collection")}
          >
            Back to Collection
          </Button>
        </div>
      </div>
    );
  }

  return <NftEditor nft={nft} isPremium={isPremium} />;
}

export default function EditorPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[calc(100vh-7.5rem)] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      }
    >
      <EditorContent />
    </Suspense>
  );
}
