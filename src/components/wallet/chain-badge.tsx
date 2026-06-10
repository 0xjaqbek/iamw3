"use client";

import { Badge } from "@/components/ui/badge";
import type { Chain } from "@/types";
import { getChainLabel, getChainColor } from "@/lib/wallets";

interface ChainBadgeProps {
  chain: Chain;
  size?: "sm" | "md";
  className?: string;
}

const chainIcons: Record<Chain, string> = {
  ethereum: "ETH",
  polygon: "MATIC",
  arbitrum: "ARB",
  optimism: "OP",
  base: "BASE",
  solana: "SOL",
  bitcoin: "BTC",
  ton: "TON",
};

export function ChainBadge({ chain, size = "sm", className }: ChainBadgeProps) {
  const color = getChainColor(chain);
  const label = getChainLabel(chain);
  const icon = chainIcons[chain];

  return (
    <Badge
      variant="outline"
      className={`gap-1.5 border-transparent ${
        size === "sm" ? "px-2 py-0.5 text-xs" : "px-3 py-1 text-sm"
      } ${className ?? ""}`}
      style={{
        backgroundColor: `${color}20`,
        color,
        borderColor: `${color}40`,
      }}
    >
      <span className="font-bold">{icon}</span>
      <span>{label}</span>
    </Badge>
  );
}
