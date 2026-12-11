"use client";

import { useEffect, useState } from "react";
import type { Locale } from "@/lib/i18n";
import { getUiTranslations } from "@/lib/ui-translations";

export function WalletLoadingStatus({
  locale,
  platform,
  updating,
}: {
  locale: Locale;
  platform: "ios" | "android" | "desktop";
  updating: boolean;
}) {
  const t = getUiTranslations(locale);
  const [delayed, setDelayed] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setDelayed(true), 8000);
    return () => window.clearTimeout(timer);
  }, []);

  // Sized to match a single wallet button so the form doesn't jump while
  // Apple Pay / Google Pay loads or updates the amount.
  const message = delayed
    ? t.walletDelayedHint
    : updating
      ? t.walletAmountUpdating
      : platform === "ios"
        ? t.applePayPreparing
        : platform === "android"
          ? t.googlePayPreparing
          : t.walletPreparing;

  return (
    <div role="status" aria-live="polite" className="absolute inset-0 z-[20] flex items-center justify-center gap-2 rounded-[12px] bg-[#eef1ed] px-3 text-[#45534b]">
      <span aria-hidden="true" className="size-4 shrink-0 animate-spin rounded-full border-2 border-[#b8c5bc] border-t-[#24543d]" />
      <span className={`line-clamp-2 text-center leading-tight ${delayed ? "text-[12px]" : "text-sm"}`}>{message}</span>
    </div>
  );
}
