// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ create: vi.fn(), rate: vi.fn(), attempt: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/stripe/server", () => ({ stripe: { checkout: { sessions: { create: mocks.create } } } }));
vi.mock("@/lib/exchange-rate", () => ({ getUsdToCurrencyRate: mocks.rate }));
vi.mock("@/lib/donation-attempt", () => ({ saveDonationAttempt: mocks.attempt }));

import { POST as cardCheckout } from "@/app/api/stripe/checkout/route";
import { POST as walletCheckout } from "@/app/api/stripe/express-checkout/route";
import { POST as hostedCheckout } from "@/app/api/stripe/hosted-checkout/route";
import { getMonthlyAuthorizationText } from "@/lib/monthly-authorization";
import { locales } from "@/lib/i18n";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.rate.mockResolvedValue(1);
  mocks.create.mockResolvedValue({ id: "cs_unit", client_secret: "unit_secret", url: "https://checkout.stripe.com/c/pay/unit" });
  mocks.attempt.mockImplementation(async () => new Response(JSON.stringify({ attemptId: "attempt-unit" }), { status: 201 }));
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => { vi.restoreAllMocks(); });

const page = { campaignSlug: "akram-shake", campaignPath: "/akram-shake-2" };
const donor = { firstName: "Test", lastName: "Donor", email: "unit@example.com", displayPublicly: false };


function request(frequency: "monthly" | "one_time"): Request {
  return new Request("https://example.org/api/stripe/checkout", {
    method: "POST",
    body: JSON.stringify({ campaignId: "campaign-unit", ...page,
      ...donor, donor, amountCents: 2500,
      frequency, currency: "USD", coverFee: false, locale: "en", displayPublicly: true }),
  });
}

const hidden = { payment_method_reuse_agreement: { position: "hidden" } };

describe.each([
  ["card", cardCheckout],
  ["wallet", walletCheckout],
  ["hosted", hostedCheckout],
] as const)("%s Checkout reuse agreement", (name, checkout) => {
  it("hides Stripe's reuse agreement on monthly sessions", async () => {
    const response = await checkout(request("monthly"));
    expect(response.status).toBe(200);
    const options = mocks.create.mock.calls[0][0];
    expect(options.mode).toBe("subscription");
    expect(options.consent_collection).toEqual(hidden);
    if (name === "hosted") {
      // Hosted Checkout has no site UI around it, so the authorization moves
      // onto the Stripe page itself.
      expect(options.custom_text.submit.message).toBe(
        "You authorize a monthly donation of $25.00 until canceled. Cancel anytime.",
      );
    }
  });

  // Hosted Checkout only serves monthly-only pages, so it has no one-time case.
  it.skipIf(name === "hosted")("leaves one-time sessions unchanged", async () => {
    const response = await checkout(request("one_time"));
    expect(response.status).toBe(200);
    const options = mocks.create.mock.calls[0][0];
    expect(options.mode).toBe("payment");
    expect(options.consent_collection).toBeUndefined();
    expect(options.custom_text).toBeUndefined();
  });
});

describe("monthly authorization text", () => {
  it.each(locales)("names the amount for %s", (locale) => {
    expect(getMonthlyAuthorizationText(locale, "AMOUNT")).toContain("AMOUNT");
  });
});
