"use client";

import { Button } from "@/components/ui/button";
import { ChainBadge } from "./chain-badge";
import { useAppStore } from "@/stores/app-store";

export function WalletList() {
  const { connectedWallets, removeWallet } = useAppStore();

  if (connectedWallets.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
        Connected Wallets
      </p>
      <div className="flex flex-wrap gap-2">
        {connectedWallets.map((wallet) => (
          <div
            key={wallet.address}
            className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5"
          >
            <ChainBadge chain={wallet.chain} size="sm" />
            <span className="font-mono text-xs text-foreground">
              {formatAddress(wallet.address)}
            </span>
            <Button
              variant="ghost"
              size="icon-xs"
              className="rounded-full text-muted-foreground hover:text-foreground"
              onClick={() => removeWallet(wallet.address)}
              aria-label={`Remove ${wallet.address}`}
            >
              <XIcon className="h-3 w-3" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}

function formatAddress(address: string): string {
  if (address.length <= 14) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function XIcon({ className }: { className?: string }) {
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
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}
