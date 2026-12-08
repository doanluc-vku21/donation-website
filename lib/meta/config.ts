// Primary Meta Pixel and Conversions API dataset.
export const metaPixelId =
  process.env.NEXT_PUBLIC_META_PIXEL_ID || "1116237120993773";

export const secondaryMetaPixelId = "1142267214941539";
export const dualPixelHost = "donate.mealsupport.org";

export function isDualPixelCheckout(metadata: Record<string, string> | null) {
  // Older in-flight Sessions can still have a validated original campaign URL.
  if (metadata?.meta_checkout_host) return metadata.meta_checkout_host === dualPixelHost;
  try {
    return new URL(metadata?.meta_source_url || "").hostname === dualPixelHost;
  } catch {
    return false;
  }
}

export function metaPurchaseEventId(sessionId: string) {
  return `purchase_${sessionId}`;
}

export function metaDonateEventId(sessionId: string) {
  return `donate-${sessionId}`;
}
