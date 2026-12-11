import { describe, expect, it } from "vitest";
import {
  CRYPTO_COINS,
  availableCryptoCoins,
  cryptoAmountForUsd,
  isCryptoDonationEnabled,
  type CryptoWallet,
} from "@/lib/crypto-wallets";

const coin = (id: string) => CRYPTO_COINS.find(item => item.id === id)!;

describe("crypto donation amounts", () => {
  it("treats stablecoins as one US dollar", () => {
    expect(cryptoAmountForUsd(250, coin("USDT"), null)).toBe("250.00");
    expect(cryptoAmountForUsd(26.08, coin("USDC"), null)).toBe("26.08");
  });

  it("rounds other coins up so the gift is never short", () => {
    expect(cryptoAmountForUsd(250, coin("BTC"), 97_000)).toBe("0.00257732");
    expect(cryptoAmountForUsd(250, coin("ETH"), 3_500)).toBe("0.071429");
  });

  it("returns nothing without a price or amount", () => {
    expect(cryptoAmountForUsd(250, coin("BTC"), null)).toBeNull();
    expect(cryptoAmountForUsd(0, coin("USDT"), null)).toBeNull();
  });
});

describe("crypto wallets", () => {
  it("only offers coins that have an address", () => {
    const wallets: CryptoWallet[] = [
      { coin: "BTC", network: "Bitcoin", networkNote: "Mainnet", address: "bc1qexample" },
      { coin: "ETH", network: "Ethereum (ERC-20)", networkNote: "Mainnet", address: "" },
    ];
    expect(isCryptoDonationEnabled(wallets)).toBe(true);
    expect(availableCryptoCoins(wallets).map(item => item.id)).toEqual(["BTC"]);
    expect(isCryptoDonationEnabled([])).toBe(false);
  });
});
