"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";
import type { Locale } from "@/lib/i18n";

const DonateTrace = dynamic(() => import("./donate-trace").then((module) => module.DonateTrace));

function subscribe(notify: () => void) {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
}

const isEnabled = () => window.location.hash === "#donate-debug";
const isServerEnabled = () => false;

export function DonateTraceEntry({ locale }: { locale: Locale }) {
  const enabled = useSyncExternalStore(subscribe, isEnabled, isServerEnabled);
  return enabled ? <DonateTrace locale={locale} /> : null;
}
