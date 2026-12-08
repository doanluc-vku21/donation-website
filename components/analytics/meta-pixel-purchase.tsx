"use client";

import { useEffect } from "react";
import "@/lib/meta/client";
import { dualPixelHost, metaDonateEventId, metaPixelId, metaPurchaseEventId } from "@/lib/meta/config";

type MetaPixelPurchaseProps = {
  dualPixelCheckout: boolean;
  sessionId: string;
  value: number;
  currency: string;
  frequency: string;
};

// Survives React remounts when browser storage is unavailable.
const sentEvents = new Set<string>();

export function MetaPixelPurchase({ dualPixelCheckout, sessionId, value, currency, frequency }: MetaPixelPurchaseProps) {
  useEffect(() => {
    if (!Number.isFinite(value) || value <= 0) return;
    const onDualHost = window.location.hostname === dualPixelHost;
    const dual = dualPixelCheckout && onDualHost;
    const data = {
      value,
      currency: currency.toUpperCase(),
      content_name: "Donation",
      content_category: frequency === "monthly" ? "Monthly donation" : "One-time donation",
    };
    let attempts = 0;
    const sendEvent = (name: "Purchase" | "Donate", eventID: string) => {
      const storageKey = `meta-${name.toLowerCase()}-${sessionId}`;
      if (sentEvents.has(storageKey)) return true;
      try {
        if (window.sessionStorage.getItem(storageKey)) return true;
      } catch {
        // A storage policy must not suppress an otherwise valid conversion.
      }
      if (typeof window.fbq !== "function") return false;
      if (onDualHost && !dual) {
        window.fbq("trackSingle", metaPixelId, name, data, { eventID });
      } else {
        window.fbq("track", name, data, { eventID });
      }
      sentEvents.add(storageKey);
      try {
        window.sessionStorage.setItem(storageKey, "1");
      } catch {
        // In-memory deduplication remains available.
      }
      return true;
    };
    const send = () => sendEvent("Purchase", metaPurchaseEventId(sessionId)) &&
      (!dual || sendEvent("Donate", metaDonateEventId(sessionId)));
    if (send()) return;
    // The Pixel bootstrap may arrive after hydration. CAPI handles blocked JS.
    const timer = window.setInterval(() => {
      if (send() || ++attempts >= 40) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [dualPixelCheckout, sessionId, value, currency, frequency]);
  return null;
}
