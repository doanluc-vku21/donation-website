import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EXPRESS_CHECKOUT_TIMEOUT_MS, requestExpressCheckout } from "@/lib/stripe/express-checkout-client";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("wallet request recovery", () => {
  const selection = { campaignId: "test_campaign", amountCents: 5000, currency: "USD", frequency: "monthly" };

  it("preserves the selected amount and signed amount-update context", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ clientSecret: "unit_secret", sessionId: "cs_unit", updateContext: "unit_context" })));
    vi.stubGlobal("fetch", fetch);
    await expect(requestExpressCheckout(selection)).resolves.toEqual({ clientSecret: "unit_secret", sessionId: "cs_unit", updateContext: "unit_context" });
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual(selection);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(["request", "body"])("bounds a stalled %s even if the network ignores abort", async (stage) => {
    const fetch = vi.fn().mockReturnValue(stage === "request" ? new Promise(() => {}) :
      Promise.resolve({ ok: true, json: () => new Promise(() => {}) }));
    vi.stubGlobal("fetch", fetch);
    const pending = requestExpressCheckout(selection);
    const assertion = expect(pending).rejects.toMatchObject({ name: "ExpressCheckoutTimeoutError" });
    await vi.advanceTimersByTimeAsync(EXPRESS_CHECKOUT_TIMEOUT_MS);
    await assertion;
    expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("cancels an obsolete selection immediately rather than waiting for its deadline", async () => {
    const fetch = vi.fn().mockReturnValue(new Promise(() => {}));
    vi.stubGlobal("fetch", fetch);
    const controller = new AbortController();
    const pending = requestExpressCheckout(selection, controller.signal);
    const assertion = expect(pending).rejects.toMatchObject({ name: "AbortError" });
    controller.abort();
    await assertion;
    expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not create a Session for an already-canceled request", async () => {
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    const controller = new AbortController(); controller.abort();
    await expect(requestExpressCheckout(selection, controller.signal)).rejects.toMatchObject({ name: "AbortError" });
    expect(fetch).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([null, {}, { clientSecret: "unit_secret", sessionId: 123 }])("rejects malformed Session data %j", async (body) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(body))));
    await expect(requestExpressCheckout(selection)).rejects.toThrow("Unable to prepare wallet payment.");
    expect(vi.getTimerCount()).toBe(0);
  });
});
