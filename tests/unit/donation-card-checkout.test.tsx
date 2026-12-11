import { act, fireEvent, render, screen } from "@testing-library/react";
import { useEffect, useEffectEvent, type PropsWithChildren } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Currency } from "@/lib/currency";
import { locales } from "@/lib/i18n";
import { sampleCampaign } from "@/lib/sample-data";

const navigation = vi.hoisted(() => ({ pathname: "/akram-shake-2" }));
const stripe = vi.hoisted(() => ({ confirm: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => navigation.pathname }));
vi.mock("@/lib/stripe/client", () => ({ getStripePromise: () => Promise.resolve(null), prepareStripe: vi.fn() }));
vi.mock("@stripe/react-stripe-js/checkout", () => ({
  CheckoutElementsProvider: ({ children }: PropsWithChildren) => children,
  useCheckoutElements: () => ({ type: "success", checkout: { confirm: stripe.confirm } }),
  PaymentElement: ({ options }: { options?: { terms?: { card?: string } } }) => <div data-testid="card-fields" data-card-terms={options?.terms?.card ?? "auto"} />,
  ContactDetailsElement: () => <input aria-label="Stripe contact email" type="email" required />,
}));
vi.mock("@/components/donation/donation-express-checkout", () => ({
  DonationExpressCheckout: function MockWallet({ onAvailabilityChange }: { onAvailabilityChange?: (available: boolean) => void }) {
    const reportReady = useEffectEvent(() => { onAvailabilityChange?.(false); });
    useEffect(() => { reportReady(); }, []);
    return null;
  },
}));

import { DonationPayment } from "@/components/donation/donation-payment";
import { DonationFlow } from "@/components/donation/donation-flow";

beforeEach(() => {
  vi.useFakeTimers();
  stripe.confirm.mockReset().mockResolvedValue({ type: "success" });
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

async function advance(ms = 500) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}

describe("card payment email confirmation", () => {
  it("keeps monthly authorization and the actual charged total in sync without affecting one-time terms", () => {
    const props = { clientSecret: "unit_secret", locale: "en" as const, email: "donor@example.com", onBack: vi.fn() };
    const { rerender } = render(<DonationPayment {...props} frequency="monthly" amountLabel="$25.00" preloadOnly />);
    expect(screen.getByTestId("card-fields")).toHaveAttribute("data-card-terms", "never");
    expect(stripe.confirm).not.toHaveBeenCalled();

    // Opening the preloaded form must show the updated fee-inclusive total.
    rerender(<DonationPayment {...props} frequency="monthly" amountLabel="£28.50" />);
    expect(screen.getByText("You authorize a monthly donation of £28.50 until canceled. Cancel anytime.")).toBeVisible();
    expect(screen.queryByText(/monthly donation of \$25/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Donate £28.50" })).toBeEnabled();

    rerender(<DonationPayment {...props} frequency="one_time" amountLabel="£28.50" />);
    expect(screen.getByTestId("card-fields")).toHaveAttribute("data-card-terms", "auto");
    expect(screen.queryByText(/You authorize a monthly donation/)).not.toBeInTheDocument();
    expect(stripe.confirm).not.toHaveBeenCalled();
  });

  it.each(locales)("renders the monthly authorization in %s with the correct text direction", (locale) => {
    const { container } = render(<DonationPayment clientSecret="unit_secret" frequency="monthly" locale={locale} email="donor@example.com" amountLabel="€30.50" onBack={vi.fn()} />);
    const authorization = screen.getByText(/€30.50/, { selector: "p" });
    expect(authorization).toBeVisible();
    expect(authorization).not.toHaveTextContent("{amount}");
    expect(container.querySelector("section")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
    expect(screen.getByTestId("card-fields")).toHaveAttribute("data-card-terms", "never");
  });

  it("passes the latest donor email to a preloaded payment without automatically confirming", async () => {
    const props = { clientSecret: "unit_secret", frequency: "one_time" as const, locale: "en" as const, amountLabel: "$25.00", onBack: vi.fn() };
    const { rerender } = render(<DonationPayment {...props} email="" preloadOnly />);
    expect(stripe.confirm).not.toHaveBeenCalled();
    rerender(<DonationPayment {...props} email="  donor@example.com  " />);
    expect(screen.queryByRole("textbox", { name: "Stripe contact email" })).not.toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Donate $25.00" })); });
    expect(stripe.confirm).toHaveBeenCalledExactlyOnceWith({ email: "donor@example.com" });
  });

  it("lets Stripe collect the required contact email when the optional donor form was skipped", async () => {
    render(<DonationPayment frequency="one_time" clientSecret="unit_secret" locale="en" email="" amountLabel="$10.00" onBack={vi.fn()} />);
    expect(screen.getByRole("textbox", { name: "Stripe contact email" })).toBeRequired();
    expect(stripe.confirm).not.toHaveBeenCalled();
  });

  it("retains the donor email and restores the payment button after Stripe declines", async () => {
    stripe.confirm.mockResolvedValueOnce({ type: "error", error: { message: "Card was declined" } });
    render(<DonationPayment frequency="one_time" clientSecret="unit_secret" locale="en" email="donor@example.com" amountLabel="$25.00" onBack={vi.fn()} />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Donate $25.00" })); });
    expect(screen.getByRole("alert")).toHaveTextContent("Card was declined");
    expect(screen.getByRole("button", { name: "Donate $25.00" })).toBeEnabled();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Donate $25.00" })); });
    expect(stripe.confirm).toHaveBeenNthCalledWith(2, { email: "donor@example.com" });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe.each(["/akram-shake-2", "/help-mango-seller", "/help-mango-seller-1", "/help-street-vendor"])("card donation flow on %s", (pathname) => {
  function mount(currency: Currency = "USD", exchangeRate = 1) {
    navigation.pathname = pathname;
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url === "/api/donation-attempt") {
        // A pending optional reminder write must not block card confirmation.
        return new Promise<Response>(() => {});
      }
      const body = JSON.parse(String(init?.body));
      return Promise.resolve(new Response(JSON.stringify({
        clientSecret: "unit_secret", sessionId: "cs_card", totalAmountMinor: body.amountCents, currency: body.currency,
      })));
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<DonationFlow campaign={sampleCampaign} locale="en" currency={currency} exchangeRate={exchangeRate} />);
    return fetchMock;
  }

  async function chooseGift(amount: number, monthlyOffer: boolean) {
    fireEvent.click(screen.getByRole("radio", { name: "Give once" }));
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: String(amount) } });
    fireEvent.click(screen.getByRole("button", { name: /Pay.*Card/ }));
    fireEvent.click(screen.getByRole("button", { name: monthlyOffer ? /Give.*Monthly/ : /Keep my.*one-time gift/ }));
    await advance();
  }

  async function pay(firstName: string = "Test", lastName: string = "Donor") {
    fireEvent.change(screen.getByRole("textbox", { name: /First name/ }), { target: { value: firstName } });
    fireEvent.change(screen.getByRole("textbox", { name: /Last name/ }), { target: { value: lastName } });
    fireEvent.change(screen.getByRole("textbox", { name: /Email address/ }), { target: { value: "donor@example.com" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Continue to secure checkout" })); });
    expect(screen.getByRole("heading", { name: "Payment" })).toBeVisible();
    const checkout = JSON.parse(String(vi.mocked(fetch).mock.calls.find(([url]) => url === "/api/stripe/checkout")?.[1]?.body));
    expect(screen.getByTestId("card-fields")).toHaveAttribute("data-card-terms", checkout.frequency === "monthly" ? "never" : "auto");
    if (checkout.frequency === "monthly") {
      expect(screen.getByText(/You authorize a monthly donation/)).toBeVisible();
    } else {
      expect(screen.queryByText(/You authorize a monthly donation/)).not.toBeInTheDocument();
    }
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /^Donate / })); });
    expect(stripe.confirm).toHaveBeenCalledExactlyOnceWith({ email: "donor@example.com" });
  }

  it("confirms a one-time card gift with the donor email while bookkeeping is pending", async () => {
    const fetchMock = mount();
    const amount = pathname === "/help-mango-seller" || pathname === "/help-mango-seller-1" || pathname === "/help-street-vendor" ? 20 : 25;
    await chooseGift(amount, false);
    await pay();
    const calls = fetchMock.mock.calls.filter(([url]) => url === "/api/stripe/checkout");
    expect(calls).toHaveLength(1);
    expect(JSON.parse(String(calls[0][1]?.body))).toMatchObject({ frequency: "one_time", amountCents: amount * 100 });
  });

  it.each([false, true])("requires first and last names and a valid email (monthly offer: %s)", async (monthlyOffer) => {
    const fetchMock = mount();
    await chooseGift(25, monthlyOffer);
    const first = screen.getByRole("textbox", { name: /First name/ });
    const last = screen.getByRole("textbox", { name: /Last name/ });
    expect(first).toBeRequired();
    expect(last).toBeRequired();
    expect(screen.queryByPlaceholderText("Optional")).not.toBeInTheDocument();
    expect(screen.queryByText("First and last names are optional. Email is required.")).not.toBeInTheDocument();
    const email = screen.getByRole("textbox", { name: /Email address/ });
    expect(email).toBeRequired();
    const next = screen.getByRole("button", { name: "Continue to secure checkout" });
    fireEvent.change(email, { target: { value: "donor@example.com" } });
    await act(async () => { fireEvent.click(next); });
    expect(screen.getByRole("alert")).toHaveTextContent("Please enter your first name.");
    fireEvent.change(first, { target: { value: "Test" } });
    await act(async () => { fireEvent.click(next); });
    expect(screen.getByRole("alert")).toHaveTextContent("Please enter your last name.");
    expect(stripe.confirm).not.toHaveBeenCalled();
    await pay();
    const attempt = fetchMock.mock.calls.find(([url]) => url === "/api/donation-attempt");
    expect(JSON.parse(String(attempt?.[1]?.body))).toMatchObject({ firstName: "Test", lastName: "Donor", email: "donor@example.com" });
  });

  it.each([
    ["USD", 1, 25, 1000],
    ["GBP", 0.8, 20, 800],
  ] as const)("accepts the monthly upsell offer in %s", async (currency, rate, oneTimeAmount, monthlyAmount) => {
    const fetchMock = mount(currency, rate);
    await chooseGift(oneTimeAmount, true);
    await pay();
    const calls = fetchMock.mock.calls.filter(([url]) => url === "/api/stripe/checkout");
    expect(calls).toHaveLength(1);
    expect(JSON.parse(String(calls[0][1]?.body))).toMatchObject({ frequency: "monthly", amountCents: monthlyAmount, currency });
  });
});
