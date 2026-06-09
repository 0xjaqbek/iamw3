import { getAddress, AddressPurpose, BitcoinNetworkType } from "sats-connect";
import type { Address } from "@sats-connect/core";

export interface BitcoinAddresses {
  ordinalsAddress: string;
  paymentAddress: string;
  ordinalsPublicKey: string;
  paymentPublicKey: string;
}

export async function connectBitcoinWallet(): Promise<BitcoinAddresses> {
  return new Promise((resolve, reject) => {
    getAddress({
      payload: {
        purposes: [AddressPurpose.Ordinals, AddressPurpose.Payment],
        message: "Connect your Bitcoin wallet to NFT Face Filter",
        network: {
          type: BitcoinNetworkType.Mainnet,
        },
      },
      onFinish(response) {
        const ordinals = response.addresses.find(
          (a: Address) => a.purpose === AddressPurpose.Ordinals
        );
        const payment = response.addresses.find(
          (a: Address) => a.purpose === AddressPurpose.Payment
        );

        if (!ordinals || !payment) {
          reject(new Error("Required addresses not returned by wallet"));
          return;
        }

        resolve({
          ordinalsAddress: ordinals.address,
          paymentAddress: payment.address,
          ordinalsPublicKey: ordinals.publicKey,
          paymentPublicKey: payment.publicKey,
        });
      },
      onCancel() {
        reject(new Error("Bitcoin wallet connection cancelled by user"));
      },
    });
  });
}
