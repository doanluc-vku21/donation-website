import { NextResponse } from "next/server";

// Live USD prices for the non-stable coins shown in the crypto donation window.
// Cached for a minute so donors don't hit the price service on every open.
export const revalidate = 60;

const COINGECKO_URL = "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=usd";

export async function GET() {
  try {
    const response = await fetch(COINGECKO_URL, { next: { revalidate: 60 } });
    if (!response.ok) throw new Error(`price service ${response.status}`);
    const data = (await response.json()) as { bitcoin?: { usd?: number }; ethereum?: { usd?: number } };
    const prices = {
      BTC: typeof data.bitcoin?.usd === "number" ? data.bitcoin.usd : null,
      ETH: typeof data.ethereum?.usd === "number" ? data.ethereum.usd : null,
    };
    return NextResponse.json({ prices }, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } });
  } catch (error) {
    console.error("Unable to load crypto prices:", error);
    return NextResponse.json({ prices: { BTC: null, ETH: null } }, { status: 200, headers: { "Cache-Control": "no-store" } });
  }
}
