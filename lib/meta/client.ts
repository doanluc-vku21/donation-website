"use client";

declare global {
  interface Window {
    fbq?: {
      (action: string, event: string, params?: Record<string, unknown>, options?: Record<string, unknown>): void;
      (action: "trackSingle", pixelId: string, event: string, params: Record<string, unknown>, options: Record<string, unknown>): void;
    };
  }
}

function readCookie(name: string) {
  const value = document.cookie.split("; ").find((part) => part.startsWith(`${name}=`));
  try {
    return value ? decodeURIComponent(value.slice(name.length + 1)) : "";
  } catch {
    return "";
  }
}

function writeCookie(name: string, value: string) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=7776000; SameSite=Lax${secure}`;
}

export function captureMetaAttribution() {
  // Analytics storage must never prevent a donation (e.g. blocked cookies).
  try {
    const clickId = new URL(location.href).searchParams.get("fbclid");
    const existingFbc = readCookie("_fbc");
    if (clickId && /^[A-Za-z0-9_-]+$/.test(clickId) && clickId.length <= 450) {
      if (existingFbc.split(".").slice(3).join(".") !== clickId) {
        writeCookie("_fbc", `fb.1.${Date.now()}.${clickId}`);
      }
    }
    // A visitor ID, never a session/order ID or a fabricated Facebook click ID.
    if (!readCookie("_meta_external_id")) {
      writeCookie("_meta_external_id", crypto.randomUUID());
    }
    // The Pixel SDK loads after hydration (afterInteractive), so a donor can start
    // checkout, or the wallet warm-up can create a session, before the Pixel
    // has written _fbp. Create it in Meta's documented format
    // (fb.<subdomainIndex>.<creationTimeMs>.<random>), as Meta's CAPI
    // Parameter Builder does. The Pixel reuses an existing _fbp, so browser and
    // server events still carry the same browser ID. Never overwrite one.
    if (!readCookie("_fbp")) {
      const random = crypto.getRandomValues(new Uint32Array(1))[0] % 9_000_000_000 + 1_000_000_000;
      writeCookie("_fbp", `fb.1.${Date.now()}.${random}`);
    }
  } catch {
    // Storage may be unavailable in restricted browsers.
  }
}

export function metaCheckoutFetch(input: string, init?: RequestInit) {
  captureMetaAttribution();
  return fetch(input, init);
}
