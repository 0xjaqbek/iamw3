"use client";

import { AuthButton } from "@/components/auth/auth-button";

export function Header() {
  return (
    <header className="fixed top-0 left-0 right-0 z-50 flex h-14 items-center justify-between border-b border-border bg-background/80 px-4 backdrop-blur-sm">
      <div className="flex items-center gap-2">
        <span className="text-lg font-bold">NFT Filter</span>
      </div>
      <AuthButton />
    </header>
  );
}
