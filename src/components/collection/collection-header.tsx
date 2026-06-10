"use client";

import { ConnectWalletDialog } from "@/components/wallet/connect-wallet-dialog";
import { WalletList } from "@/components/wallet/wallet-list";
import { AddressPasteInput } from "@/components/wallet/address-paste-input";

export function CollectionHeader() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">NFT Collection</h1>
        <ConnectWalletDialog />
      </div>
      <AddressPasteInput />
      <WalletList />
    </div>
  );
}
