import type { ReactNode } from "react";
import { DonateTraceEntry } from "@/components/donation/donate-trace-entry";
import { getLocale } from "@/lib/i18n-server";

export default async function HelpGazaLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();

  return (
    <>
      {children}
      <DonateTraceEntry locale={locale} />
    </>
  );
}
