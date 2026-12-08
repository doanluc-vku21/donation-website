// @vitest-environment node
import { createHash } from "node:crypto";
import type Stripe from "stripe";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { buildMetaPurchase, buildMetaUserData, captureMetaCheckoutRequest, captureMetaRequest, sendMetaPurchase } from "@/lib/meta/server";

function session(overrides: Partial<Stripe.Checkout.Session> = {}) {
  return {
    id: "cs_test_emq", payment_status: "paid", amount_total: 5175,
    currency: "usd", livemode: true,
    metadata: { frequency: "one_time", meta_source_url: "https://donate.example/campaign" },
    ...overrides,
  } as Stripe.Checkout.Session;
}
const sha = (value: string) => createHash("sha256").update(value).digest("hex");

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("Meta matching data", () => {
  it("normalizes and hashes available identity, preserving actual browser identifiers", () => {
    const result = buildMetaUserData(session({
      customer_details: {
        email: " Jane@Example.COM ", phone: "+1 (415) 555-0123", name: "Jane O'Neil",
        address: { city: "New York", state: "NY", postal_code: "10001-1234", country: "US", line1: null, line2: null },
      } as Stripe.Checkout.Session.CustomerDetails,
      metadata: { meta_external_id: "visitor-123", meta_fbp: "fb.1.1700000000000.12345",
        meta_fbc: "fb.1.1700000000000.Real_Click", meta_ip_address: "2001:db8::1", meta_user_agent: "donor-browser" },
    }));
    expect(result).toEqual({
      em: [sha("jane@example.com")], ph: [sha("14155550123")], fn: [sha("jane")], ln: [sha("oneil")],
      ct: [sha("newyork")], st: [sha("ny")], zp: [sha("10001")], country: [sha("us")], external_id: [sha("visitor-123")],
      fbp: "fb.1.1700000000000.12345", fbc: "fb.1.1700000000000.Real_Click",
      client_ip_address: "2001:db8::1", client_user_agent: "donor-browser",
    });
    expect(JSON.stringify(result)).not.toContain("jane@example.com");
  });

  it("uses form metadata when wallets provide no details, without placeholder names or guessed local phone", () => {
    expect(buildMetaUserData(session({ metadata: { donor_email: " USER@example.com ", donor_first_name: "Éva", donor_phone: "020 1234 5678" } })))
      .toEqual({ em: [sha("user@example.com")], fn: [sha("éva")] });
    expect(buildMetaUserData(session({ metadata: {} }))).toEqual({});
  });

  it("captures the original browser context and only trusts the configured proxy", () => {
    vi.stubEnv("VERCEL", "1");
    const request = new Request("https://donate.example/api/stripe/checkout", { headers: {
      cookie: "_fbp=fb.1.1700000000000.123; _fbc=fb.1.1700000000000.ClickABC; _meta_external_id=62a53afc-fb42-4207-b81e-e66a22582804",
      "user-agent": "visitor-agent", "x-vercel-forwarded-for": "203.0.113.8", "x-forwarded-for": "198.51.100.2",
      referer: "https://donate.example/campaign?email=secret@example.com&fbclid=NewClick#form",
    } });
    expect(captureMetaRequest(request)).toEqual({ meta_fbp: "fb.1.1700000000000.123", meta_fbc: "fb.1.1700000000000.ClickABC",
      meta_external_id: "62a53afc-fb42-4207-b81e-e66a22582804", meta_user_agent: "visitor-agent", meta_ip_address: "203.0.113.8",
      meta_source_url: "https://donate.example/campaign" });
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("META_TRUST_PROXY_HEADERS", "false");
    expect(captureMetaRequest(request)).not.toHaveProperty("meta_ip_address");
  });

  it("records the original Checkout host even without a referrer and leaves it untouched on updates", () => {
    const req = new Request("https://donate.mealsupport.org/api/stripe/checkout");
    expect(captureMetaCheckoutRequest(req)).toEqual({ meta_checkout_host: "donate.mealsupport.org" });
    expect(captureMetaRequest(new Request("https://foodhope.org/api/stripe/express-checkout/update")))
      .not.toHaveProperty("meta_checkout_host");
  });

  it("does not invent Facebook cookies or accept foreign source URLs", () => {
    const request = new Request("https://donate.example/api/stripe/checkout", { headers: {
      cookie: "_fbp=bad; _fbc=%xx", referer: "https://other.example/?fbclid=Forged", "x-forwarded-for": "not-an-ip",
    } });
    expect(captureMetaRequest(request)).toEqual({});
    const clicked = captureMetaRequest(new Request("https://donate.example/api/stripe/checkout", {
      headers: { referer: "https://donate.example/campaign?fbclid=Actual_Click" },
    }));
    expect(clicked.meta_fbc).toMatch(/^fb\.1\.\d{13}\.Actual_Click$/);
  });

  it("uses the verified charged total, payment timestamp and a stable event ID", () => {
    const event = buildMetaPurchase(session(), 1700000030);
    expect(event).toMatchObject({ event_name: "Purchase", event_id: "purchase_cs_test_emq", event_time: 1700000030,
      action_source: "website", custom_data: { value: 51.75, currency: "USD" } });
    expect(() => buildMetaPurchase(session({ payment_status: "unpaid" }), 1700000030)).toThrow("verified paid");
    expect(() => buildMetaPurchase(session({ amount_total: null }), 1700000030)).toThrow("verified paid");
  });
});

describe("Meta delivery", () => {
  function enable() {
    vi.stubEnv("META_CAPI_ENABLED", "true");
    vi.stubEnv("META_CAPI_ACCESS_TOKEN", "fake-unit-test-token");
    vi.stubEnv("META_TEST_EVENT_CODE", "");
  }
  it("skips disabled delivery and sandbox payments without a test code", async () => {
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    vi.stubEnv("META_CAPI_ENABLED", "false");
    expect(await sendMetaPurchase(session(), 1700000000)).toBe(false);
    enable();
    expect(await sendMetaPurchase(session({ livemode: false }), 1700000000)).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("keeps tokens out of URLs and accepts only an acknowledged event", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    enable(); vi.stubEnv("META_TEST_EVENT_CODE", "TEST_EXAMPLE");
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ events_received: 1 }), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    expect(await sendMetaPurchase(session({ livemode: false }), 1700000000)).toBe(true);
    const [url, options] = fetch.mock.calls[0];
    expect(url).not.toContain("fake-unit-test-token");
    expect(options.headers.Authorization).toBe("Bearer fake-unit-test-token");
    expect(JSON.parse(options.body).test_event_code).toBe("TEST_EXAMPLE");
    fetch.mockResolvedValueOnce(new Response(JSON.stringify({ events_received: 0 }), { status: 200 }));
    await expect(sendMetaPurchase(session(), 1700000000)).rejects.toThrow("did not accept");
  });
  it("sends the same two conversions with dataset-specific credentials and requires both acknowledgements", async () => {
    enable();
    vi.stubEnv("META_PIXEL_1_TOKEN", "token-a");
    vi.stubEnv("META_PIXEL_2_TOKEN", "token-b");
    const fetch = vi.fn().mockImplementation(async () => Response.json({ events_received: 2 }));
    vi.stubGlobal("fetch", fetch);
    const pixels = ["1116237120993773", "1142267214941539"];
    for (const pixel of pixels) await sendMetaPurchase(session(), 1700000000, pixel, "both");
    const requests = fetch.mock.calls.map(([url, options]) => ({ url, token: options.headers.Authorization, body: JSON.parse(options.body) }));
    expect(requests.map(item => item.url)).toEqual(pixels.map(id => `https://graph.facebook.com/v25.0/${id}/events`));
    expect(requests.map(item => item.token)).toEqual(["Bearer token-a", "Bearer token-b"]);
    expect(requests[1].body).toEqual(requests[0].body);
    const purchase = buildMetaPurchase(session(), 1700000000);
    expect(requests[0].body.data).toEqual([purchase, { ...purchase, event_name: "Donate", event_id: "donate-cs_test_emq" }]);
    fetch.mockResolvedValueOnce(Response.json({ events_received: 1 }));
    await expect(sendMetaPurchase(session(), 1700000000, pixels[1], "both")).rejects.toThrow("did not accept");
    vi.stubEnv("META_PIXEL_2_TOKEN", "");
    await expect(sendMetaPurchase(session(), 1700000000, pixels[1], "both")).rejects.toThrow("Pixel 2");
    expect(fetch).toHaveBeenCalledTimes(3);
  });
  it("records acceptance latency without logging matching data, session IDs or response bodies", async () => {
    enable();
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(Date, "now").mockReturnValueOnce(1700000002000).mockReturnValueOnce(1700000002077);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ events_received: 1, messages: ["private-response"] }), { status: 200 })));
    expect(await sendMetaPurchase(session({ customer_email: "private@example.com" }), 1700000000)).toBe(true);
    expect(log).toHaveBeenCalledWith("Meta CAPI Purchase accepted", {
      pixel_id: "1116237120993773", event_names: ["Purchase"],
      event_ref: sha("cs_test_emq").slice(0, 16), event_time: 1700000000,
      accepted_at: "2023-11-14T22:13:22.077Z", delivery_lag_ms: 2077, request_duration_ms: 77,
    });
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/cs_test_emq|private|fake-unit-test-token/);
  });
  it("does not log acceptance when Meta rejects the event or times out", async () => {
    enable();
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    const fetch = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ events_received: 0 }), { status: 200 }))
      .mockRejectedValueOnce(new Error("timeout"));
    vi.stubGlobal("fetch", fetch);
    await expect(sendMetaPurchase(session(), 1700000000)).rejects.toThrow();
    await expect(sendMetaPurchase(session(), 1700000000)).rejects.toThrow();
    expect(log).not.toHaveBeenCalled();
  });
  it("rejects errors for webhook retry without exposing Meta response bodies", async () => {
    enable();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { message: "sensitive-body" } }), { status: 400 })));
    await expect(sendMetaPurchase(session(), 1700000000)).rejects.toThrow("HTTP 400");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("sensitive-network-detail")));
    await expect(sendMetaPurchase(session(), 1700000000)).rejects.toThrow("webhook retry is required");
  });

  it("includes only bounded Meta codes and a validated trace ID in a delivery error", async () => {
    enable();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: {
      code: 100, error_subcode: 2804008, fbtrace_id: "AbC_1234Trace", message: "person@example.com fake-unit-test-token",
      error_user_msg: "private donor payload", error_data: { secret: "private-response-data" },
    } }), { status: 400 })));
    let failure: unknown;
    try { await sendMetaPurchase(session(), 1700000000); } catch (error) { failure = error; }
    expect(String(failure)).toBe("Error: Meta CAPI did not accept Purchase (HTTP 400; code 100; subcode 2804008; trace AbC_1234Trace); webhook retry is required.");
    expect(JSON.stringify(failure)).not.toMatch(/person@example|fake-unit-test-token|private/);
  });

  it.each(["fake-unit-test-token", "person@example.com", "Trace\nprivate-message", "a".repeat(100), "f".repeat(64), "sk_live_private_credential"])("omits unsafe trace data rather than logging it (%s)", async trace => {
    enable();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: {
      code: "190 private-message", error_subcode: -1, fbtrace_id: trace, message: "private-response-message",
    } }), { status: 400 })));
    await expect(sendMetaPurchase(session(), 1700000000)).rejects.toThrow(/^Meta CAPI did not accept Purchase \(HTTP 400\); webhook retry is required\.$/);
  });

  it("keeps the event ID and original payment time stable when a failed delivery is retried", async () => {
    enable();
    const fetch = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: 190 } }), { status: 400 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ events_received: 1 }), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    await expect(sendMetaPurchase(session(), 1700000010)).rejects.toThrow("code 190");
    expect(await sendMetaPurchase(session(), 1700000010)).toBe(true);
    const events = fetch.mock.calls.map(([, options]) => JSON.parse(String(options.body)).data[0]);
    expect(events.map(event => event.event_id)).toEqual(["purchase_cs_test_emq", "purchase_cs_test_emq"]);
    expect(events.map(event => event.event_time)).toEqual([1700000010, 1700000010]);
  });
});
