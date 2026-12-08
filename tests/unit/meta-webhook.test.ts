// @vitest-environment node
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  constructEvent: vi.fn(), retrieve: vi.fn(), update: vi.fn(),
  send: vi.fn(), maybeSingle: vi.fn(), from: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/stripe/server", () => ({ stripe: {
  webhooks: { constructEvent: mocks.constructEvent },
  checkout: { sessions: { retrieve: mocks.retrieve, update: mocks.update } },
} }));
vi.mock("@/lib/meta/server", () => ({ metaCapiEnabled: () => true, sendMetaPurchase: mocks.send }));
vi.mock("@/lib/resend", () => ({ resend: { emails: { send: vi.fn() } } }));
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: { from: mocks.from } }));

import { POST } from "@/app/api/webhooks/stripe/route";

const paidSession = {
  id: "cs_webhook", payment_status: "paid", currency: "usd", amount_total: 2000,
  created: 1700000000, livemode: true,
  metadata: { campaign_id: "campaign-test", donor_email: "test@example.com", donor_first_name: "Test",
    charged_donation_amount_cents: "2000", charged_fee_amount_cents: "0",
    normalized_donation_usd_cents: "2000", normalized_fee_usd_cents: "0", normalized_total_usd_cents: "2000",
    usd_exchange_rate: "1" },
};
function request(signature = true) {
  return new Request("https://donate.example/api/webhooks/stripe", {
    method: "POST", headers: signature ? { "stripe-signature": "unit-test-signature" } : {}, body: "{}",
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "fake-unit-test-secret");
  mocks.constructEvent.mockReturnValue({ type: "checkout.session.completed", created: 1700000010, data: { object: paidSession } });
  mocks.retrieve.mockResolvedValue(paidSession);
  mocks.update.mockResolvedValue({});
  mocks.send.mockResolvedValue(true);
  // Donation already exists; receipt was already claimed/sent. This verifies
  // delivery still runs on retries, without re-inserting or emailing anything.
  const query: Record<string, unknown> = {};
  for (const method of ["select", "eq", "is", "or", "update"]) query[method] = vi.fn(() => query);
  query.maybeSingle = mocks.maybeSingle;
  mocks.from.mockReturnValue(query);
  mocks.maybeSingle.mockResolvedValueOnce({ data: { id: "donation-existing" }, error: null })
    .mockResolvedValueOnce({ data: null, error: null });
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("signed Stripe webhook and Meta delivery", () => {
  it("sends alongside the existing-donation path, using the original event time, and records acceptance", async () => {
    expect((await POST(request())).status).toBe(200);
    expect(mocks.send).toHaveBeenCalledWith(paidSession, 1700000010, "1116237120993773", "purchase");
    expect(mocks.update).toHaveBeenCalledWith("cs_webhook", {
      metadata: { meta_purchase_sent_at: expect.any(String) },
    });
  });
  it("reads a fresh marker instead of replaying the immutable webhook snapshot", async () => {
    mocks.retrieve.mockResolvedValue({ ...paidSession, metadata: { ...paidSession.metadata, meta_purchase_sent_at: "already-sent" } });
    expect((await POST(request())).status).toBe(200);
    expect(mocks.send).not.toHaveBeenCalled();
  });
  it.each(["1116237120993773", "1142267214941539"])("retries only the unacknowledged Pixel when %s fails", async failedPixel => {
    const metadata: Record<string, string> = { ...paidSession.metadata, meta_checkout_host: "donate.mealsupport.org" };
    mocks.retrieve.mockImplementation(async () => ({ ...paidSession, metadata: { ...metadata } }));
    mocks.update.mockImplementation(async (_id, update) => Object.assign(metadata, update.metadata));
    mocks.send.mockImplementation(async (_session, _time, pixel) => {
      if (pixel === failedPixel) throw new Error("Meta unavailable");
      return true;
    });
    expect((await POST(request())).status).toBe(500);
    expect(mocks.send.mock.calls.map(call => call.slice(2))).toEqual([
      ["1116237120993773", "both"], ["1142267214941539", "both"],
    ]);
    expect(metadata[`meta_paid_${failedPixel}_sent_at`]).toBeUndefined();
    mocks.send.mockClear().mockResolvedValue(true);
    mocks.maybeSingle.mockResolvedValueOnce({ data: { id: "existing" }, error: null })
      .mockResolvedValueOnce({ data: null, error: null });
    expect((await POST(request())).status).toBe(200);
    expect(mocks.send.mock.calls.map(call => call.slice(2))).toEqual([[failedPixel, "both"]]);
    expect(metadata.meta_purchase_sent_at).toBeTruthy();
  });
  it("honors a legacy primary Purchase marker independently of Donate and the other Pixel", async () => {
    mocks.retrieve.mockResolvedValue({ ...paidSession, metadata: { ...paidSession.metadata,
      meta_source_url: "https://donate.mealsupport.org/gaza-food", meta_purchase_sent_at: "existing",
    } });
    expect((await POST(request())).status).toBe(200);
    expect(mocks.send.mock.calls.map(call => call.slice(2))).toEqual([
      ["1116237120993773", "donate"], ["1142267214941539", "both"],
    ]);
  });
  it("returns 500 on delivery failure so Stripe retries even though the donation exists", async () => {
    mocks.send.mockRejectedValue(new Error("Meta CAPI unavailable"));
    expect((await POST(request())).status).toBe(500);
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("does not record delivery for a skipped sandbox event", async () => {
    mocks.send.mockResolvedValue(false);
    expect((await POST(request())).status).toBe(200);
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("does not wait for a slow donation lookup before sending CAPI, but awaits both paths", async () => {
    let finishLookup!: (value: { data: { id: string }; error: null }) => void;
    mocks.maybeSingle.mockReset().mockImplementationOnce(() => new Promise(resolve => {
      finishLookup = resolve;
    })).mockResolvedValue({ data: null, error: null });

    let finished = false;
    const response = POST(request()).then(result => { finished = true; return result; });
    await vi.waitFor(() => expect(mocks.update).toHaveBeenCalled());
    expect(finished).toBe(false);
    finishLookup({ data: { id: "donation-existing" }, error: null });
    expect((await response).status).toBe(200);
  });
  it("delivers CAPI despite a database failure, and skips accepted CAPI on the accounting retry", async () => {
    mocks.maybeSingle.mockReset().mockResolvedValueOnce({ data: null, error: { code: "database-unavailable" } });
    expect((await POST(request())).status).toBe(500);
    expect(mocks.send).toHaveBeenCalledTimes(1);
    expect(mocks.update).toHaveBeenCalledTimes(1);

    mocks.retrieve.mockResolvedValue({ ...paidSession, metadata: { ...paidSession.metadata, meta_purchase_sent_at: "accepted" } });
    mocks.maybeSingle.mockResolvedValueOnce({ data: { id: "donation-existing" }, error: null })
      .mockResolvedValueOnce({ data: null, error: null });
    expect((await POST(request())).status).toBe(200);
    expect(mocks.send).toHaveBeenCalledTimes(1);
  });
  it("finishes pending accounting even when CAPI fails immediately", async () => {
    let finishLookup!: (value: { data: { id: string }; error: null }) => void;
    mocks.maybeSingle.mockReset().mockImplementationOnce(() => new Promise(resolve => {
      finishLookup = resolve;
    })).mockResolvedValue({ data: null, error: null });
    mocks.send.mockRejectedValue(new Error("Meta CAPI unavailable"));
    let finished = false;
    const response = POST(request()).then(result => { finished = true; return result; });
    await vi.waitFor(() => expect(mocks.send).toHaveBeenCalled());
    expect(finished).toBe(false);
    finishLookup({ data: { id: "donation-existing" }, error: null });
    expect((await response).status).toBe(500);
    expect(mocks.maybeSingle).toHaveBeenCalledTimes(2);
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("retries a failed acceptance-marker write with the original event time", async () => {
    mocks.update.mockRejectedValueOnce(new Error("Stripe unavailable"));
    expect((await POST(request())).status).toBe(500);
    mocks.maybeSingle.mockResolvedValueOnce({ data: { id: "donation-existing" }, error: null })
      .mockResolvedValueOnce({ data: null, error: null });
    expect((await POST(request())).status).toBe(200);
    expect(mocks.send.mock.calls).toEqual([[paidSession, 1700000010, "1116237120993773", "purchase"], [paidSession, 1700000010, "1116237120993773", "purchase"]]);
  });
  it("keeps both failure causes visible when accounting and CAPI fail together", async () => {
    const accountingError = new Error("Database unavailable");
    const capiError = new Error("Meta CAPI unavailable");
    mocks.maybeSingle.mockReset().mockRejectedValueOnce(accountingError);
    mocks.send.mockRejectedValueOnce(capiError);
    expect((await POST(request())).status).toBe(500);
    const failure = vi.mocked(console.error).mock.calls.at(-1)?.[1];
    expect(failure).toBeInstanceOf(AggregateError);
    expect((failure as AggregateError).errors).toEqual([accountingError, capiError]);
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("also delivers asynchronously confirmed payments", async () => {
    mocks.constructEvent.mockReturnValue({ type: "checkout.session.async_payment_succeeded", created: 1700000090, data: { object: paidSession } });
    expect((await POST(request())).status).toBe(200);
    expect(mocks.send).toHaveBeenCalledWith(paidSession, 1700000090, "1116237120993773", "purchase");
  });
  it("does not send unpaid, missing-signature or invalid-signature events", async () => {
    mocks.constructEvent.mockReturnValueOnce({ type: "checkout.session.completed", data: { object: { ...paidSession, payment_status: "unpaid" } } });
    expect((await POST(request())).status).toBe(200);
    expect((await POST(request(false))).status).toBe(400);
    mocks.constructEvent.mockImplementationOnce(() => { throw new Error("invalid signature"); });
    expect((await POST(request())).status).toBe(400);
    expect(mocks.send).not.toHaveBeenCalled();
    expect(mocks.retrieve).not.toHaveBeenCalled();
  });
});
