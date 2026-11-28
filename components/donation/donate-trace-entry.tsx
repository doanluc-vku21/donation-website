"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";
import type { Locale } from "@/lib/i18n";

const DonateTrace = dynamic(() => import("./donate-trace").then((module) => module.DonateTrace));

function subscribe(notify: () => void) {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
}

const getHash = () => window.location.hash;
const getServerHash = () => "";

export function DonateTraceEntry({ locale }: { locale: Locale }) {
  const hash = useSyncExternalStore(subscribe, getHash, getServerHash);
  const token = /^#donate-debug=(\d{10}\.[a-f0-9]{64})$/.exec(hash)?.[1];
  if (hash !== "#donate-debug" && !token) return null;
  return <DonateTrace key={hash} locale={locale} reportToken={token} />;
}
