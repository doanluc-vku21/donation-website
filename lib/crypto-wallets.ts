// Wallets that donors can send crypto to directly. Payments are NOT verified:
// the "I've transferred" button only shows a thank-you page, so crypto gifts
// never send a Meta donation event or a receipt email.
//
// Addresses are public. Never put a private key or recovery phrase here.

export type CryptoCoinId = "USDT" | "USDC" | "BTC" | "ETH";

export type CryptoCoin = {
  id: CryptoCoinId;
  name: string;
  // Stablecoins are worth 1 USD; other coins use the live price.
  stable: boolean;
  // Decimal places shown for the amount to send.
  decimals: number;
};

export type CryptoWallet = {
  coin: CryptoCoinId;
  network: string;
  networkNote: string;
  address: string;
};

export const CRYPTO_COINS: CryptoCoin[] = [
  { id: "USDT", name: "USDT", stable: true, decimals: 2 },
  { id: "USDC", name: "USDC", stable: true, decimals: 2 },
  { id: "BTC", name: "BTC", stable: false, decimals: 8 },
  { id: "ETH", name: "ETH", stable: false, decimals: 6 },
];

// The organization's own deposit addresses. A wallet with an empty
// address is hidden, and the crypto button only shows when at least one
// wallet has an address.
export const CRYPTO_WALLETS: CryptoWallet[] = [
  { coin: "USDT", network: "Tron (TRC-20)", networkNote: "Low fee", address: "TXLMTTazFpX1upKmSvr7u1AKY5bL1nNHjv" },
  { coin: "USDT", network: "BNB Chain (BEP-20)", networkNote: "Low fee", address: "0x5abb2dbdde10c078210a5ead1bb5d613163c6058" },
  { coin: "USDT", network: "Ethereum (ERC-20)", networkNote: "Higher fee", address: "0x5abb2dbdde10c078210a5ead1bb5d613163c6058" },
  { coin: "USDT", network: "Polygon", networkNote: "Low fee", address: "0x5abb2dbdde10c078210a5ead1bb5d613163c6058" },
  { coin: "USDC", network: "Ethereum (ERC-20)", networkNote: "Higher fee", address: "0x5abb2dbdde10c078210a5ead1bb5d613163c6058" },
  { coin: "USDC", network: "BNB Chain (BEP-20)", networkNote: "Low fee", address: "0x5abb2dbdde10c078210a5ead1bb5d613163c6058" },
  { coin: "USDC", network: "Solana", networkNote: "Low fee", address: "7HitujjQRjwcD8aiVnUitzuWgZSxvXGcbiF9r6fdgvry" },
  { coin: "BTC", network: "Bitcoin", networkNote: "Mainnet", address: "13rCnCYb5sgtLy4wLuMCx1S9XBJ9HaP1eq" },
  { coin: "ETH", network: "Ethereum (ERC-20)", networkNote: "Higher fee", address: "0x5abb2dbdde10c078210a5ead1bb5d613163c6058" },
  { coin: "ETH", network: "BNB Chain (BEP-20)", networkNote: "Low fee", address: "0x5abb2dbdde10c078210a5ead1bb5d613163c6058" },
];

export function availableCryptoWallets(wallets: CryptoWallet[] = CRYPTO_WALLETS): CryptoWallet[] {
  return wallets.filter(wallet => wallet.address.trim().length > 0);
}

export function availableCryptoCoins(wallets: CryptoWallet[] = CRYPTO_WALLETS): CryptoCoin[] {
  const live = availableCryptoWallets(wallets);
  return CRYPTO_COINS.filter(coin => live.some(wallet => wallet.coin === coin.id));
}

export function isCryptoDonationEnabled(wallets: CryptoWallet[] = CRYPTO_WALLETS): boolean {
  return availableCryptoWallets(wallets).length > 0;
}

// Returns the amount of `coin` worth `usd`, rounded UP so the gift is never short.
export function cryptoAmountForUsd(usd: number, coin: CryptoCoin, usdPrice: number | null): string | null {
  if (!(usd > 0)) return null;
  const price = coin.stable ? 1 : usdPrice;
  if (!price || !(price > 0)) return null;
  const factor = 10 ** coin.decimals;
  const units = Math.ceil((usd / price) * factor - 1e-9) / factor;
  return units.toFixed(coin.decimals);
}
