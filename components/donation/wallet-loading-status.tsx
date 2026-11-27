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

  return (
    <div role="status" aria-live="polite" className="absolute inset-0 z-[20] flex items-center justify-center gap-2 rounded-[12px] bg-[#eef1ed] px-3 text-sm text-[#45534b]">
      <span aria-hidden="true" className="size-4 shrink-0 animate-spin rounded-full border-2 border-[#b8c5bc] border-t-[#24543d]" />
      <span className="text-center leading-tight">
        <span className="block">{updating ? t.walletAmountUpdating : platform === "ios" ? t.applePayPreparing : platform === "android" ? t.googlePayPreparing : t.walletPreparing}</span>
        {(delayed || !updating) && <span className="mt-1 block text-xs text-[#68726c]">{delayed ? t.walletDelayedHint : t.walletPreparingHint}</span>}
      </span>
    </div>
  );
}
