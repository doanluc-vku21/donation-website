"use client";

import { metaCheckoutFetch } from "@/lib/meta/client";

export const EXPRESS_CHECKOUT_TIMEOUT_MS = 15_000;

type ExpressCheckoutResult = {
  clientSecret: string;
  sessionId: string;
  updateContext?: string;
};

// Bound both the request and response body. A stalled speculative warm-up must
// not leave the shared promise (and the visible wallet spinner) pending forever.
export async function requestExpressCheckout(
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<ExpressCheckoutResult> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;
  const deadline = new Promise<never>((_, reject) => {
    onAbort = () => {
      reject(new DOMException("Checkout request canceled.", "AbortError"));
      controller.abort();
    };
    if (signal?.aborted) onAbort();
    else signal?.addEventListener("abort", onAbort, { once: true });
    timer = setTimeout(() => {
      const error = new Error("Wallet preparation timed out.");
      error.name = "ExpressCheckoutTimeoutError";
      reject(error);
      controller.abort();
    }, EXPRESS_CHECKOUT_TIMEOUT_MS);
  });

  const operation = (async () => {
    if (controller.signal.aborted) throw new DOMException("Checkout request canceled.", "AbortError");
    const response = await metaCheckoutFetch("/api/stripe/express-checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data: unknown = await response.json();
    if (!response.ok || !data || typeof data !== "object" ||
        !("clientSecret" in data) || typeof data.clientSecret !== "string" || !data.clientSecret ||
        !("sessionId" in data) || typeof data.sessionId !== "string" || !data.sessionId) {
      throw new Error("Unable to prepare wallet payment.");
    }
    return {
      clientSecret: data.clientSecret,
      sessionId: data.sessionId,
      updateContext: "updateContext" in data && typeof data.updateContext === "string" ? data.updateContext : undefined,
    };
  })();

  try {
    return await Promise.race([operation, deadline]);
  } finally {
    clearTimeout(timer);
    if (onAbort) signal?.removeEventListener("abort", onAbort);
  }
}
