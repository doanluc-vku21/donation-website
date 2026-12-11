import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useEffect, useEffectEvent, type ImgHTMLAttributes } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sampleCampaign } from "@/lib/sample-data";
import { DONATION_MODAL_OPEN_EVENT } from "@/components/donation/donation-modal-events";
import { DonationModalTrigger } from "@/components/donation/donation-modal-trigger";
import { donationModalBootstrapScript } from "@/lib/donation-modal-bootstrap";
import type { Currency } from "@/lib/currency";
import { familyFeedingPresets } from "@/lib/donation-presets";
import { HELP_GAZA_ONE_TIME_DONATION_OPTIONS } from "@/lib/help-gaza-campaign";
import { MANGO_SELLER_ONE_TIME_DONATION_OPTIONS } from "@/lib/mango-seller-campaign";
import type { Campaign } from "@/lib/sample-data";
import { withStreetVendorDonationOptions } from "@/lib/street-vendor-campaign";

const navigation = vi.hoisted(() => ({ pathname: "/gaza-food" }));
const walletReadiness = vi.hoisted(() => ({ reportReady: true, available: true, update: undefined as undefined | ((amount: number) => Promise<void>) }));
const stripePreparation = vi.hoisted(() => ({ prepare: vi.fn() }));
const walletAvailability = vi.hoisted(() => new Map<string, (available: boolean) => void>());
vi.mock("@/lib/stripe/client", () => ({ prepareStripe: stripePreparation.prepare }));
vi.mock("next/navigation", () => ({ usePathname: () => navigation.pathname }));
vi.mock("next/image", () => ({
  // Mock the framework's image wrapper with the native DOM element in jsdom.
  // eslint-disable-next-line @next/next/no-img-element
  default: (props: ImgHTMLAttributes<HTMLImageElement>) => <img {...props} alt="" />,
}));
vi.mock("@/components/donation/donation-payment", () => ({ DonationPayment: () => null }));
function MockWallet({ clientSecret, onAvailabilityChange, onAmountUpdater }: { clientSecret: string; onAvailabilityChange?: (available: boolean) => void; onAmountUpdater?: (update: (amount: number) => Promise<void>) => void }) {
  useEffect(() => {
    if (onAvailabilityChange) walletAvailability.set(clientSecret, onAvailabilityChange);
    return () => { walletAvailability.delete(clientSecret); };
  }, [clientSecret, onAvailabilityChange]);
  const reportReady = useEffectEvent(() => {
    if (!walletReadiness.reportReady) return;
    onAvailabilityChange?.(walletReadiness.available);
    if (walletReadiness.update) onAmountUpdater?.(walletReadiness.update);
  });
  useEffect(() => { reportReady(); }, [clientSecret]);
  return <div data-testid="wallet-session">{clientSecret}</div>;
}
vi.mock("@/components/donation/donation-express-checkout", () => ({
  DonationExpressCheckout: MockWallet,
}));

import { DonationModal } from "@/components/donation/donation-modal";

beforeEach(() => {
  vi.useFakeTimers(); navigation.pathname = "/gaza-food"; walletReadiness.available = true; walletReadiness.update = undefined;
  walletReadiness.reportReady = true;
  stripePreparation.prepare.mockClear();
  walletAvailability.clear();
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)");
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function advance(ms: number) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}
let campaignIndex = 0;
function mountModal(campaign: Campaign = sampleCampaign) {
  render(<DonationModal campaign={{ ...campaign, id: `loading-campaign-${++campaignIndex}` }} content={{ _id: "test-content", title: "Test campaign", slug: campaign.slug }}
    locale="en" currency="USD" exchangeRate={1} />);
}
function openModal() {
  act(() => { window.dispatchEvent(new Event(DONATION_MODAL_OPEN_EVENT)); });
}
function response(id: string) {
  return new Response(JSON.stringify({ clientSecret: `${id}_secret`, sessionId: id }), { status: 200 });
}

describe("Apple Pay session loading", () => {
  it("opens from a server-rendered Donate click made before any React button handler exists", async () => {
    new Function(donationModalBootstrapScript)();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response("cs_native_early")));
    const button = document.createElement("button");
    button.setAttribute("data-donation-trigger", "");
    document.body.appendChild(button);
    button.click();
    button.remove();
    mountModal(); await advance(1);
    expect(screen.getByRole("dialog")).toBeVisible();
    await advance(1);
    expect(screen.getByTestId("wallet-session")).toHaveTextContent("cs_native_early_secret");
  });

  it("does not reset the current form when another open event arrives", async () => {
    navigation.pathname = "/help-gaza";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response("cs_repeat_open")));
    mountModal(); openModal(); await advance(1);
    fireEvent.click(screen.getByRole("button", { name: /Pay.*Card/ }));
    expect(screen.getByRole("heading", { name: "Make your gift go even further" })).toBeVisible();
    openModal(); await advance(1);
    expect(screen.getByRole("heading", { name: "Make your gift go even further" })).toBeVisible();
  });

  it("still opens if speculative Stripe initialization throws synchronously", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (Windows NT 10.0)");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response("cs_warmup_failure")));
    stripePreparation.prepare.mockImplementationOnce(() => { throw new Error("Initialization blocked"); });
    mountModal(); openModal(); await advance(1);
    expect(screen.getByRole("dialog")).toBeVisible();
    expect(screen.getByRole("button", { name: /Pay.*Card/ })).toBeEnabled();
  });

  it("honors a Donate tap before the separate modal mounts", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response("cs_early_tap")));
    render(<DonationModalTrigger locale="en" />);
    fireEvent.click(screen.getByRole("button", { name: "Donate" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    mountModal();
    await advance(1);
    expect(screen.getByRole("dialog")).toBeVisible();
    await advance(1);
    expect(screen.getByTestId("wallet-session")).toHaveTextContent("cs_early_tap_secret");
  });

  it("keeps the same slow wallet mounted and accepts its late availability without requiring a reload", async () => {
    walletReadiness.reportReady = false;
    const fetch = vi.fn().mockResolvedValue(response("cs_slow_sdk"));
    vi.stubGlobal("fetch", fetch);
    mountModal(); openModal(); await advance(1);
    const wallet = screen.getByTestId("wallet-session");
    await advance(8000);
    expect(screen.getByText(/Wallet payment is taking longer than expected/)).toBeVisible();
    expect(screen.getByRole("button", { name: /Pay.*Card/ })).toBeEnabled();
    await advance(15_000);
    act(() => { walletAvailability.get("cs_slow_sdk_secret")!(true); });
    expect(screen.getByTestId("wallet-session")).toBe(wallet);
    expect(wallet.closest("[inert]")).toBeNull();
    expect(screen.queryByText(/Getting Apple Pay ready/)).not.toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("retries a timed-out request only on intent and ignores the old late response", async () => {
    navigation.pathname = "/help-gaza";
    let resolveOld!: (response: Response) => void;
    const fetch = vi.fn().mockImplementation(() => new Promise<Response>((resolve) => { resolveOld = resolve; }));
    vi.stubGlobal("fetch", fetch);
    vi.spyOn(console, "error").mockImplementation(() => {});
    mountModal(); openModal(); await advance(1);
    // The shared warm-up expires, followed by one foreground recovery request.
    await advance(30_001);
    expect(screen.getByText(/Wallet payment could not load/)).toBeVisible();
    expect(screen.getByRole("button", { name: /Pay.*Card/ })).toBeEnabled();
    const attempts = fetch.mock.calls.length;
    await advance(30_000);
    expect(fetch).toHaveBeenCalledTimes(attempts);
    fetch.mockResolvedValueOnce(response("cs_manual_retry"));
    fireEvent.click(screen.getByRole("button", { name: "Retry wallet" }));
    await advance(1);
    expect(screen.getByTestId("wallet-session")).toHaveTextContent("cs_manual_retry_secret");
    await act(async () => { resolveOld(response("cs_old_late")); });
    expect(screen.queryByText("cs_old_late_secret")).not.toBeInTheDocument();
    expect(screen.queryByText(/Wallet payment could not load/)).not.toBeInTheDocument();
  });

  it("warms the recommended $100 wallet and shows all six descending street-vendor amounts for both frequencies", async () => {
    navigation.pathname = "/help-street-vendor";
    let sessionIndex = 0;
    const fetch = vi.fn().mockImplementation(() => Promise.resolve(response(`cs_street_six_${++sessionIndex}`)));
    vi.stubGlobal("fetch", fetch);
    mountModal({ ...sampleCampaign, slug: "help-street-vendor", donationOptions: withStreetVendorDonationOptions(sampleCampaign.donationOptions) });
    await advance(121);
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toMatchObject({ amountCents: 10000, frequency: "one_time" });
    openModal(); await advance(1);
    const checkOptions = () => {
      const radios = within(screen.getByRole("group", { name: "Donation amount" })).getAllByRole("radio");
      expect(radios).toHaveLength(6);
      for (const [index, amount] of [200, 150, 100, 75, 50, 25].entries()) {
        expect(radios[index]).toHaveAccessibleName(amount === 100 ? /^\$100\s*Recommended$/ : `$${amount}`);
      }
      expect(screen.getByRole("radio", { name: /^\$100\s*Recommended$/ })).toBeChecked();
      expect(screen.getByPlaceholderText("Enter amount")).toHaveValue(100);
      expect(screen.getByRole("button", { name: "Pay $100 by Card" })).toBeEnabled();
    };
    checkOptions();
    fireEvent.click(screen.getByRole("radio", { name: "Monthly" }));
    await advance(1000);
    checkOptions();
    expect(screen.queryByRole("radio", { name: "$125" })).not.toBeInTheDocument();
    for (const amount of [200, 150]) {
      fireEvent.click(screen.getByRole("radio", { name: `$${amount}` }));
      await advance(1000);
      expect(screen.getByPlaceholderText("Enter amount")).toHaveValue(amount);
      const request = fetch.mock.calls.filter(([url]) => url === "/api/stripe/express-checkout").at(-1);
      expect(JSON.parse(String(request?.[1]?.body))).toMatchObject({ amountCents: amount * 100, frequency: "monthly" });
    }
  });

  it("prepares the $250 one-time Gaza wallet before opening and reuses it for the default amount", async () => {
    navigation.pathname = "/help-gaza";
    const fetch = vi.fn().mockResolvedValue(response("cs_gaza_default"));
    vi.stubGlobal("fetch", fetch);
    mountModal({
      ...sampleCampaign,
      donationOptions: [...familyFeedingPresets("monthly"), ...HELP_GAZA_ONE_TIME_DONATION_OPTIONS],
    });
    await advance(121);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toBe("/api/stripe/express-checkout");
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toMatchObject({
      amountCents: 25_000, currency: "USD", frequency: "one_time", campaignPath: "/help-gaza",
    });

    openModal();
    await advance(1);
    expect(screen.getByTestId("wallet-session")).toHaveTextContent("cs_gaza_default_secret");
    expect(screen.getByRole("button", { name: "Pay $250 by Card" })).toBeEnabled();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("selects the mango seller's recommended $50 gift and sends the new one-time presets to wallet checkout", async () => {
    navigation.pathname = "/help-mango-seller";
    let sessionIndex = 0;
    const fetch = vi.fn().mockImplementation(() => Promise.resolve(response(`cs_mango_presets_${++sessionIndex}`)));
    vi.stubGlobal("fetch", fetch);
    mountModal({
      ...sampleCampaign,
      slug: "help-mango-seller",
      donationOptions: [
        { amountUsd: 5000, frequency: "monthly", featured: true, impactText: "" },
        ...MANGO_SELLER_ONE_TIME_DONATION_OPTIONS,
      ],
    });
    openModal(); await advance(1);
    fireEvent.click(screen.getByRole("radio", { name: "Give once" }));
    await advance(1000);
    expect(screen.getByRole("radio", { name: /\$50.*Recommended/ })).toBeChecked();
    expect(screen.getByPlaceholderText("Enter amount")).toHaveValue(50);
    expect(screen.getByRole("button", { name: "Pay $50 by Card" })).toBeEnabled();
    expect(screen.queryByRole("radio", { name: /\$100|\$150/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "$20" })).not.toBeInTheDocument();
    for (const amount of [25, 75]) {
      fireEvent.click(screen.getByRole("radio", { name: `$${amount}` }));
      await advance(1000);
      expect(screen.getByPlaceholderText("Enter amount")).toHaveValue(amount);
      const walletRequest = fetch.mock.calls.filter(([url]) => url === "/api/stripe/express-checkout").at(-1);
      expect(JSON.parse(String(walletRequest?.[1]?.body))).toMatchObject({
        amountCents: amount * 100, frequency: "one_time", campaignPath: "/help-mango-seller", currency: "USD",
      });
    }
  });

  it.each(["/akram-shake-2", "/help-mango-seller", "/help-mango-seller-1", "/help-street-vendor"])("mirrors presets and applies the \\$5 minimum on %s", async pathname => {
    navigation.pathname = pathname;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response("cs_ryan")));
    mountModal(); openModal(); await advance(1);
    const input = screen.getByPlaceholderText("Enter amount");
    expect(input).toHaveValue(50);
    expect(screen.queryByText(/The minimum donation amount is/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: /\$100/ }));
    expect(input).toHaveValue(100);
    expect(screen.getByRole("radio", { name: /\$100/ })).toBeChecked();
    fireEvent.change(input, { target: { value: "4" } });
    expect(screen.getByText("The minimum donation amount is $5.")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /Pay.*Card/ }));
    expect(screen.getByText("The minimum donation amount is $5.")).toBeVisible();
    fireEvent.change(input, { target: { value: "5" } });
    expect(screen.queryByText("The minimum donation amount is $5.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Pay.*Card/ })).toBeEnabled();
    fireEvent.click(screen.getByRole("radio", { name: "Monthly" }));
    fireEvent.change(input, { target: { value: "4.99" } });
    expect(screen.getByText("The minimum donation amount is $5.")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /Pay.*Card/ }));
    expect(screen.getByText("The minimum donation amount is $5.")).toBeVisible();
    fireEvent.change(input, { target: { value: "5" } });
    expect(screen.queryByText("The minimum donation amount is $5.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Pay.*Card/ })).toBeEnabled();
  });

  it("requires first and last names and a valid email on Akram before Hosted Checkout", async () => {
    navigation.pathname = "/akram-shake-1";
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetch = vi.fn((url: string, init?: RequestInit) => {
      void init;
      return Promise.resolve(url === "/api/donation-attempt"
        ? new Response(JSON.stringify({ attemptId: "unit_optional_names" }))
        : new Response(JSON.stringify({ error: "Unit checkout reached" }), { status: 400 }));
    });
    vi.stubGlobal("fetch", fetch);
    mountModal(); openModal(); await advance(1);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "Pay $50 with Card or Apple Pay" })); });
    await advance(1);
    const first = screen.getByRole("textbox", { name: /First name/ });
    const last = screen.getByRole("textbox", { name: /Last name/ });
    expect(first).toBeRequired();
    expect(last).toBeRequired();
    const email = screen.getByRole("textbox", { name: /Email address/ });
    expect(email).toBeRequired();
    expect(screen.queryByText("First and last names are optional. Email is required.")).not.toBeInTheDocument();
    act(() => { fireEvent.click(screen.getByRole("button", { name: "Continue to Secure Payment" })); });
    expect(screen.getByRole("alert")).toHaveTextContent(/first name/i);
    expect(fetch).not.toHaveBeenCalled();
    act(() => { fireEvent.change(first, { target: { value: "Ada" } }); fireEvent.change(last, { target: { value: "Lovelace" } }); });
    act(() => { fireEvent.click(screen.getByRole("button", { name: "Continue to Secure Payment" })); });
    expect(screen.getByRole("alert")).toHaveTextContent(/email/i);
    expect(fetch).not.toHaveBeenCalled();
    act(() => { fireEvent.change(email, { target: { value: "invalid-email" } }); fireEvent.click(screen.getByRole("button", { name: "Continue to Secure Payment" })); });
    expect(screen.getByRole("alert")).toHaveTextContent(/valid email/i);
    expect(fetch).not.toHaveBeenCalled();
    act(() => { fireEvent.change(email, { target: { value: "unit@example.com" } }); });
    act(() => { fireEvent.click(screen.getByRole("button", { name: "Continue to Secure Payment" })); });
    await advance(5);
    const hostedRequest = fetch.mock.calls.find(([url]) => url === "/api/stripe/hosted-checkout");
    expect(hostedRequest).toBeDefined();
    expect(JSON.parse(String(hostedRequest?.[1]?.body))).toMatchObject({ prepareDonationAttempt: true, frequency: "monthly", donor: { firstName: "Ada", lastName: "Lovelace", email: "unit@example.com" } });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(["/api/stripe/hosted-checkout"]);
    expect(screen.getByRole("alert")).toHaveTextContent("Unit checkout reached");
  });

  it("recovers from a stuck direct checkout after 30 seconds and retains its identity for an uncertain retry", async () => {
    navigation.pathname = "/akram-shake-1";
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>()
      .mockImplementationOnce(() => new Promise<Response>(() => {}))
      .mockResolvedValue(new Response(JSON.stringify({ error: "Unit definitive failure" }), { status: 503 }));
    vi.stubGlobal("fetch", fetch);
    mountModal(); openModal(); await advance(1);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "Pay $50 with Card or Apple Pay" })); });
    await advance(1);
    act(() => {
      fireEvent.change(screen.getByRole("textbox", { name: /First name/ }), { target: { value: "Ada" } });
      fireEvent.change(screen.getByRole("textbox", { name: /Last name/ }), { target: { value: "Lovelace" } });
      fireEvent.change(screen.getByRole("textbox", { name: /Email address/ }), { target: { value: "unit@example.com" } });
    });
    act(() => { fireEvent.click(screen.getByRole("button", { name: "Continue to Secure Payment" })); });
    await advance(29_999);
    expect(screen.getByRole("button", { name: "Opening checkout..." })).toBeDisabled();
    await advance(1);
    expect(screen.getByRole("alert")).toHaveTextContent("Opening the payment page took too long. Please try again.");
    expect(screen.getByRole("button", { name: "Continue to Secure Payment" })).toBeEnabled();
    expect(fetch.mock.calls[0][1]?.signal?.aborted).toBe(true);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "Continue to Secure Payment" })); });
    await advance(1);
    const identities = fetch.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).checkoutRequestId);
    expect(identities[0]).toBeTruthy();
    expect(identities[1]).toBe(identities[0]);
    expect(screen.getByRole("alert")).toHaveTextContent("Unit definitive failure");
  });

  it("continues requiring names on other Hosted Checkout entry pages", async () => {
    navigation.pathname = "/gaza-help";
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    mountModal(); openModal(); await advance(1);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "Pay $50 by Card" })); });
    await advance(1);
    expect(screen.getByRole("textbox", { name: /First name/ })).toBeRequired();
    expect(screen.getByRole("textbox", { name: /Last name/ })).toBeRequired();
    act(() => { fireEvent.click(screen.getByRole("button", { name: "Continue to secure checkout" })); });
    expect(screen.getByRole("alert")).toHaveTextContent(/first name/i);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("offers only monthly gifts and keeps wallet warm-up disabled on the direct Akram page", async () => {
    navigation.pathname = "/akram-shake-1";
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    mountModal(); await advance(121); openModal(); await advance(1);
    expect(screen.getByRole("radio", { name: "Monthly" })).toBeChecked();
    expect(screen.queryByRole("radio", { name: "Give once" })).not.toBeInTheDocument();
    act(() => { fireEvent.click(screen.getByRole("button", { name: "Close donation form" })); });
    await advance(151); openModal(); await advance(1);
    expect(screen.getByRole("radio", { name: "Monthly" })).toBeChecked();
    expect(screen.queryByRole("radio", { name: "Give once" })).not.toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
    expect(stripePreparation.prepare).not.toHaveBeenCalled();
  });

  it.each(["/gaza-food", "/gaza-food/donate", "/akram-shake-3"])("offers only monthly gifts on %s, including after reopening", async (path) => {
    navigation.pathname = path;
    const fetch = vi.fn().mockImplementation(() => Promise.resolve(response("cs_monthly_only")));
    vi.stubGlobal("fetch", fetch);
    mountModal(); await advance(121); openModal(); await advance(1);
    expect(screen.getByRole("radio", { name: "Monthly" })).toBeChecked();
    expect(screen.queryByRole("radio", { name: "Give once" })).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Donation frequency" })).toHaveClass("grid-cols-1");
    act(() => { fireEvent.click(screen.getByRole("button", { name: "Close donation form" })); });
    await advance(151); openModal(); await advance(1);
    expect(screen.getByRole("radio", { name: "Monthly" })).toBeChecked();
    expect(screen.queryByRole("radio", { name: "Give once" })).not.toBeInTheDocument();
    for (const [, init] of fetch.mock.calls) {
      expect(JSON.parse(init.body)).toMatchObject({ frequency: "monthly", campaignPath: path });
    }
  });

  it("does not initialize a competing card checkout until the donor chooses Card", async () => {
    const fetch = vi.fn((url) => Promise.resolve(url === "/api/stripe/checkout"
      ? new Response(JSON.stringify({ clientSecret: "card_secret", sessionId: "cs_card", totalAmountMinor: 5000, currency: "USD" }))
      : response("cs_wallet_priority")));
    vi.stubGlobal("fetch", fetch);
    mountModal(); await advance(121); openModal(); await advance(1000);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(["/api/stripe/express-checkout"]);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "Pay $50 by Card" })); });
    await advance(200);
    expect(fetch.mock.calls.filter(([url]) => url === "/api/stripe/checkout")).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Your information" })).toBeInTheDocument();
  });

  it("updates a preset amount in the existing wallet instead of initializing another iframe", async () => {
    walletReadiness.update = vi.fn().mockResolvedValue(undefined);
    const express = vi.fn().mockImplementation(() => Promise.resolve(response("cs_preset_reuse")));
    vi.stubGlobal("fetch", express);
    mountModal(); await advance(121); openModal(); await advance(1);
    const wallet = screen.getByTestId("wallet-session");
    act(() => { fireEvent.click(screen.getByRole("radio", { name: /\$100\b/ })); });
    await advance(1);
    expect(walletReadiness.update).toHaveBeenCalledExactlyOnceWith(10000);
    expect(screen.getByTestId("wallet-session")).toBe(wallet);
    expect(wallet.closest("[inert]")).toBeNull();
    expect(express).toHaveBeenCalledOnce();
    act(() => { fireEvent.click(screen.getByRole("radio", { name: /^\$50(?!\d)/ })); });
    await advance(1);
    expect(walletReadiness.update).toHaveBeenLastCalledWith(5000);
    expect(express).toHaveBeenCalledOnce();
  });

  it("blocks stale preset amounts and serializes changes while a wallet update is in flight", async () => {
    let complete!: () => void;
    const update = vi.fn().mockReturnValueOnce(new Promise<void>((resolve) => { complete = resolve; }))
      .mockResolvedValue(undefined);
    walletReadiness.update = update;
    const fetch = vi.fn().mockImplementation(() => Promise.resolve(response("cs_preset_serial")));
    vi.stubGlobal("fetch", fetch);
    mountModal(); await advance(121); openModal(); await advance(1);
    const wallet = screen.getByTestId("wallet-session");
    act(() => { fireEvent.click(screen.getByRole("radio", { name: /\$100\b/ })); });
    await advance(1);
    expect(wallet.closest("[inert]")).not.toBeNull();
    act(() => { fireEvent.click(screen.getByRole("radio", { name: /^\$50(?!\d)/ })); });
    await advance(1);
    expect(update).toHaveBeenCalledExactlyOnceWith(10000);
    expect(wallet.closest("[inert]")).not.toBeNull();
    await act(async () => { complete(); });
    await advance(1);
    expect(update).toHaveBeenLastCalledWith(5000);
    expect(wallet.closest("[inert]")).toBeNull();
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("keeps monthly and one-time wallets separate when amount reuse is available", async () => {
    navigation.pathname = "/akram-shake";
    walletReadiness.update = vi.fn().mockResolvedValue(undefined);
    const fetch = vi.fn().mockResolvedValueOnce(response("cs_once_boundary"))
      .mockResolvedValueOnce(response("cs_monthly_boundary"));
    vi.stubGlobal("fetch", fetch);
    mountModal(); await advance(121); openModal(); await advance(1);
    act(() => { fireEvent.click(screen.getByRole("radio", { name: "Monthly" })); });
    await advance(1);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({ frequency: "monthly" });
    expect(walletReadiness.update).not.toHaveBeenCalled();
  });

  it("replaces a wallet after a failed preset update instead of enabling an uncertain amount", async () => {
    walletReadiness.update = vi.fn().mockRejectedValue(new Error("SDK total mismatch"));
    const fetch = vi.fn().mockResolvedValueOnce(response("cs_failed_preset"))
      .mockResolvedValueOnce(response("cs_fresh_preset"));
    vi.stubGlobal("fetch", fetch);
    mountModal(); await advance(121); openModal(); await advance(1);
    const oldWallet = screen.getByTestId("wallet-session");
    act(() => { fireEvent.click(screen.getByRole("radio", { name: /\$100\b/ })); });
    await advance(2);
    await advance(1);
    expect(walletReadiness.update).toHaveBeenCalledExactlyOnceWith(10000);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(oldWallet).not.toBeInTheDocument();
    expect(screen.getByTestId("wallet-session")).toHaveTextContent("cs_fresh_preset_secret");
    expect(screen.getByTestId("wallet-session").closest("[inert]")).toBeNull();
  });

  it("creates a separate Session for a preset below the amount-update endpoint minimum", async () => {
    walletReadiness.update = vi.fn().mockResolvedValue(undefined);
    const fetch = vi.fn().mockResolvedValueOnce(response("cs_regular_preset"))
      .mockResolvedValueOnce(response("cs_small_preset"));
    vi.stubGlobal("fetch", fetch);
    render(<DonationModal campaign={{ ...sampleCampaign, id: `loading-campaign-${++campaignIndex}`,
      donationOptions: [...sampleCampaign.donationOptions.map((option) => ({ ...option, frequency: "monthly" as const })),
        { ...sampleCampaign.donationOptions[0], frequency: "monthly", amountUsd: 300, featured: false }] }}
      content={{ _id: "test-content", title: "Test campaign", slug: sampleCampaign.slug }}
      locale="en" currency="USD" exchangeRate={1} />);
    await advance(121); openModal(); await advance(1);
    act(() => { fireEvent.click(screen.getByRole("radio", { name: /^\$3$/ })); });
    await advance(1);
    await advance(1);
    expect(walletReadiness.update).not.toHaveBeenCalled();
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({ amountCents: 300 });
    expect(screen.getByText("cs_small_preset_secret").closest("[inert]")).toBeNull();
  });

  it("restores the same wallet when availability changes on the Akram screenshot page", async () => {
    navigation.pathname = "/akram-shake-2";
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => Promise.resolve(response("cs_akram"))));
    mountModal(); await advance(121); openModal(); await advance(1);
    const wallet = screen.getByTestId("wallet-session");
    expect(wallet.closest("[inert]")).toBeNull();
    expect(screen.getByTestId("wallet-card-divider")).toBeInTheDocument();
    act(() => { walletAvailability.get("cs_akram_secret")!(false); });
    expect(wallet.closest("[inert]")).not.toBeNull();
    expect(screen.queryByTestId("wallet-card-divider")).not.toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    act(() => { walletAvailability.get("cs_akram_secret")!(true); });
    expect(screen.getByTestId("wallet-session")).toBe(wallet);
    expect(wallet.closest("[inert]")).toBeNull();
    expect(screen.getByTestId("wallet-card-divider")).toBeInTheDocument();
  });

  it("shows the one-time wallet first and reuses the monthly wallet when switching back on Akram", async () => {
    navigation.pathname = "/akram-shake-2";
    const express = vi.fn().mockResolvedValueOnce(response("cs_one_time")).mockResolvedValueOnce(response("cs_monthly"));
    vi.stubGlobal("fetch", vi.fn((url) => url === "/api/stripe/express-checkout" ? express() : Promise.resolve(response("cs_card"))));
    mountModal(); await advance(121); openModal(); await advance(1);
    const oneTimeWallet = screen.getByText("cs_one_time_secret");
    act(() => { fireEvent.click(screen.getByRole("radio", { name: "Monthly" })); });
    await advance(1);
    const monthlyWallet = screen.getByText("cs_monthly_secret");
    expect(monthlyWallet.closest("[inert]")).toBeNull();
    expect(oneTimeWallet.closest("[inert]")).not.toBeNull();
    act(() => { fireEvent.click(screen.getByRole("radio", { name: "Give once" })); });
    await advance(1);
    expect(screen.getByText("cs_one_time_secret")).toBe(oneTimeWallet);
    expect(oneTimeWallet.closest("[inert]")).toBeNull();
    expect(monthlyWallet.closest("[inert]")).not.toBeNull();
    expect(express).toHaveBeenCalledTimes(2);
  });

  it("starts custom amount synchronization at 200ms and retains the existing Apple Pay DOM", async () => {
    walletReadiness.update = vi.fn().mockResolvedValue(undefined);
    const express = vi.fn().mockImplementation(() => Promise.resolve(response("cs_reuse")));
    vi.stubGlobal("fetch", vi.fn((url) => url === "/api/stripe/express-checkout" ? express() : Promise.resolve(response("cs_card"))));
    mountModal(); await advance(121); openModal(); await advance(1);
    const wallet = screen.getByTestId("wallet-session");
    act(() => { fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "123.45" } }); });
    await advance(199); expect(walletReadiness.update).not.toHaveBeenCalled();
    await advance(1);
    expect(walletReadiness.update).toHaveBeenCalledExactlyOnceWith(12345);
    expect(express).toHaveBeenCalledOnce();
    expect(screen.getByTestId("wallet-session")).toBe(wallet);
    expect(wallet.closest("[inert]")).toBeNull();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("serializes quick edits and keeps the button inert until the latest amount has synchronized", async () => {
    let complete!: () => void;
    const update = vi.fn().mockReturnValueOnce(new Promise<void>((resolve) => { complete = resolve; })).mockResolvedValue(undefined);
    walletReadiness.update = update;
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => Promise.resolve(response("cs_serial"))));
    mountModal(); await advance(121); openModal(); await advance(1);
    const input = screen.getByRole("spinbutton");
    const wallet = screen.getByTestId("wallet-session");
    act(() => { fireEvent.change(input, { target: { value: "100" } }); fireEvent.blur(input); });
    await advance(1);
    act(() => { fireEvent.change(input, { target: { value: "200" } }); fireEvent.blur(input); });
    await advance(250);
    expect(update).toHaveBeenCalledExactlyOnceWith(10000);
    expect(wallet.closest("[inert]")).not.toBeNull();
    await act(async () => { complete(); });
    expect(wallet.closest("[inert]")).not.toBeNull();
    await advance(200);
    expect(update.mock.calls).toEqual([[10000], [20000]]);
    expect(screen.getByTestId("wallet-session")).toBe(wallet);
    expect(wallet.closest("[inert]")).toBeNull();
  });

  it("does not expose the original amount while a mutation is still in flight", async () => {
    let complete!: () => void;
    walletReadiness.update = vi.fn().mockReturnValueOnce(new Promise<void>((resolve) => { complete = resolve; })).mockResolvedValue(undefined);
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => Promise.resolve(response("cs_return_original"))));
    mountModal(); await advance(121); openModal(); await advance(1);
    const input = screen.getByRole("spinbutton"); const wallet = screen.getByTestId("wallet-session");
    act(() => { fireEvent.change(input, { target: { value: "100" } }); fireEvent.blur(input); });
    await advance(1);
    act(() => { fireEvent.change(input, { target: { value: "50" } }); });
    expect(wallet.closest("[inert]")).not.toBeNull();
    await act(async () => { complete(); });
    expect(wallet.closest("[inert]")).not.toBeNull();
    await advance(200);
    expect(walletReadiness.update).toHaveBeenLastCalledWith(5000);
    expect(wallet.closest("[inert]")).toBeNull();
  });

  it("replaces an ambiguous Session if the in-place update fails", async () => {
    walletReadiness.update = vi.fn().mockRejectedValue(new Error("SDK refresh failed"));
    const express = vi.fn().mockResolvedValueOnce(response("cs_ambiguous")).mockResolvedValueOnce(response("cs_fresh"));
    vi.stubGlobal("fetch", vi.fn((url) => url === "/api/stripe/express-checkout" ? express() : Promise.resolve(response("cs_card"))));
    mountModal(); await advance(121); openModal(); await advance(1);
    act(() => { fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "100" } }); });
    await advance(200); await advance(1);
    expect(express).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("wallet-session")).toHaveTextContent("cs_fresh_secret");
    expect(screen.getByTestId("wallet-session").closest("[inert]")).toBeNull();
  });

  it("never reuses a mutated warm-up as the default amount after closing the modal", async () => {
    walletReadiness.update = vi.fn().mockResolvedValue(undefined);
    const express = vi.fn().mockResolvedValueOnce(response("cs_mutated_warm")).mockResolvedValueOnce(response("cs_new_default"));
    vi.stubGlobal("fetch", vi.fn((url) => url === "/api/stripe/express-checkout" ? express() : Promise.resolve(response("cs_card"))));
    mountModal(); await advance(121); openModal(); await advance(1);
    act(() => { fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "100" } }); });
    await advance(200);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "Close donation form" })); });
    await advance(151);
    expect(screen.getByTestId("wallet-session")).toHaveTextContent("cs_new_default_secret");
    openModal(); await advance(1);
    expect(screen.getByRole("radio", { name: /^\$50(?!\d)/ })).toBeChecked();
    expect(screen.getByTestId("wallet-session")).toHaveTextContent("cs_new_default_secret");
    expect(express).toHaveBeenCalledTimes(2);
  });

  it("defers the Google Pay wallet subtree on Android until the donation modal opens", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (Linux; Android 14) Chrome/153 Mobile");
    const fetch = vi.fn().mockResolvedValue(response("cs_android_intent"));
    vi.stubGlobal("fetch", fetch);
    mountModal();
    expect(stripePreparation.prepare).not.toHaveBeenCalled();
    await advance(120); await advance(1);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("wallet-session")).not.toBeInTheDocument();
    openModal(); await advance(1);
    expect(stripePreparation.prepare).toHaveBeenCalled();
    expect(screen.getByTestId("wallet-session")).toHaveTextContent("cs_android_intent_secret");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("shows custom-amount preparation instead of leaving an apparently clickable stale wallet", async () => {
    let resolveCustom!: (value: Response) => void;
    const custom = new Promise<Response>((resolve) => { resolveCustom = resolve; });
    const express = vi.fn().mockResolvedValueOnce(response("cs_custom_default")).mockReturnValueOnce(custom);
    const fetch = vi.fn<typeof globalThis.fetch>((url) => url === "/api/stripe/express-checkout" ? express() : Promise.resolve(new Response(JSON.stringify({ clientSecret: "card_secret", sessionId: "cs_card", totalAmountMinor: 12345, currency: "USD" }))));
    vi.stubGlobal("fetch", fetch);
    mountModal();
    await advance(120); await advance(1);
    openModal(); await advance(1);
    const oldWallet = screen.getByTestId("wallet-session");
    const input = screen.getByRole("spinbutton");
    act(() => { fireEvent.change(input, { target: { value: "123.45" } }); });
    expect(screen.getByRole("status")).toHaveTextContent("Updating payment amount");
    expect(oldWallet.closest("[inert]")).not.toBeNull();
    await advance(100);
    expect(express).toHaveBeenCalledTimes(1);
    act(() => { fireEvent.blur(input); });
    expect(express).toHaveBeenCalledTimes(2);
    const customCall = fetch.mock.calls.filter(([url]) => url === "/api/stripe/express-checkout")[1];
    expect(JSON.parse((customCall[1] as RequestInit).body as string)).toMatchObject({ amountCents: 12345, currency: "USD" });
    act(() => { fireEvent.blur(input); });
    expect(express).toHaveBeenCalledTimes(2);
    await act(async () => { resolveCustom(response("cs_custom_ready")); });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByText("cs_custom_ready_secret").closest("[inert]")).toBeNull();
  });

  it("keeps the cached wallet mounted through an invalid intermediate custom amount", async () => {
    const fetch = vi.fn().mockResolvedValue(response("cs_retained_custom"));
    vi.stubGlobal("fetch", fetch);
    mountModal(); await advance(120); await advance(1);
    openModal(); await advance(1);
    const wallet = screen.getByTestId("wallet-session");
    const input = screen.getByRole("spinbutton");
    act(() => { fireEvent.change(input, { target: { value: "1" } }); });
    expect(screen.getByTestId("wallet-session")).toBe(wallet);
    expect(wallet.closest("[inert]")).not.toBeNull();
    act(() => { fireEvent.change(input, { target: { value: "50" } }); });
    await advance(1);
    expect(screen.getByTestId("wallet-session")).toBe(wallet);
    expect(wallet.closest("[inert]")).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("does not show an endless amount-update state when the device has no supported wallet", async () => {
    walletReadiness.available = false;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response("cs_unavailable")));
    mountModal(); await advance(120); await advance(1);
    openModal(); await advance(1);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("initializes the real wallet subtree before Donate is opened and preserves it on opening", async () => {
    const fetch = vi.fn().mockResolvedValue(response("cs_warm_widget"));
    vi.stubGlobal("fetch", fetch);
    mountModal();
    expect(stripePreparation.prepare).toHaveBeenCalled();
    await advance(120);
    await advance(1);
    const warmWallet = screen.getByTestId("wallet-session");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(warmWallet.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(warmWallet.closest("[inert]")).not.toBeNull();
    openModal();
    await advance(1);
    expect(screen.getByTestId("wallet-session")).toBe(warmWallet);
    expect(warmWallet.closest("[inert]")).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("warms only the wallet while closed, without starting the separate card checkout", async () => {
    const fetch = vi.fn().mockResolvedValue(response("cs_wallet_only"));
    vi.stubGlobal("fetch", fetch);
    mountModal();
    await advance(1000);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(["/api/stripe/express-checkout"]);
  });

  it("keeps the selected amount and existing wallet when refreshed campaign statistics arrive", async () => {
    navigation.pathname = "/help-street-vendor";
    const fetch = vi.fn().mockImplementation(() => Promise.resolve(response("cs_live_statistics")));
    vi.stubGlobal("fetch", fetch);
    const campaign = { ...sampleCampaign, id: `loading-campaign-${++campaignIndex}`, slug: "help-street-vendor" };
    const content = { _id: "test-content", title: "Test campaign", slug: campaign.slug };
    const modal = (fresh: Campaign) => <DonationModal campaign={fresh} content={content} locale="en" currency="USD" exchangeRate={1} />;
    const view = render(modal(campaign));
    await advance(121);
    openModal(); await advance(1);
    fireEvent.change(screen.getByPlaceholderText("Enter amount"), { target: { value: "35" } });
    await advance(1000);
    const activeWallet = () => screen.getAllByTestId("wallet-session").find(element => element.closest("[inert]") === null);
    const wallet = activeWallet();
    expect(wallet).toBeDefined();
    const requestCount = fetch.mock.calls.length;
    view.rerender(modal({ ...campaign, raisedAmountUsd: campaign.raisedAmountUsd + 2000,
      donorCount: campaign.donorCount + 1, donationOptions: campaign.donationOptions.map(option => ({ ...option })),
      recentDonations: [...campaign.recentDonations] }));
    await advance(1000);
    expect(screen.getByPlaceholderText("Enter amount")).toHaveValue(35);
    expect(activeWallet()).toBe(wallet);
    expect(fetch).toHaveBeenCalledTimes(requestCount);
  });

  it("keeps wallet warm-up disabled on the hosted-checkout entry pages", async () => {
    navigation.pathname = "/gaza-help";
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    mountModal();
    await advance(1000);
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.queryByTestId("wallet-session")).not.toBeInTheDocument();
  });

  it("shares the warm-up when the donor opens the modal immediately", async () => {
    const fetch = vi.fn().mockImplementation((url: string) => Promise.resolve(
      url === "/api/stripe/checkout"
        ? new Response(JSON.stringify({ clientSecret: "card_secret", sessionId: "cs_card", totalAmountMinor: 5000, currency: "USD" }))
        : response("cs_immediate"),
    ));
    vi.stubGlobal("fetch", fetch);
    mountModal();
    openModal();
    await advance(1);
    await advance(120);
    expect(screen.getByTestId("wallet-session")).toHaveTextContent("cs_immediate_secret");
    expect(fetch.mock.calls.filter(([url]) => url === "/api/stripe/express-checkout")).toHaveLength(1);
  });

  it("warms the current currency after a currency change instead of mounting a stale wallet", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(response("cs_usd_warm")).mockResolvedValueOnce(response("cs_eur_warm"));
    vi.stubGlobal("fetch", fetch);
    const campaign = { ...sampleCampaign, id: `loading-campaign-${++campaignIndex}` };
    const content = { _id: "test-content", title: "Test campaign", slug: sampleCampaign.slug };
    const modal = (currency: Currency, exchangeRate: number) => <DonationModal campaign={campaign} content={content} locale="en" currency={currency} exchangeRate={exchangeRate} />;
    const view = render(modal("USD", 1));
    await advance(120);
    await advance(1);
    view.rerender(modal("EUR", 0.9));
    await advance(120);
    await advance(1);
    expect(screen.getByTestId("wallet-session")).toHaveTextContent("cs_eur_warm_secret");
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({ amountCents: 4500, currency: "EUR" });
    openModal();
    await advance(1);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("reuses the session warmed by the campaign page instead of creating another on modal open", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(response("cs_prefetched")).mockResolvedValue(response("cs_duplicate"));
    vi.stubGlobal("fetch", fetch);
    mountModal();
    await advance(120);
    expect(fetch).toHaveBeenCalledTimes(1);
    openModal();
    await advance(1);
    expect(screen.getByTestId("wallet-session")).toHaveTextContent("cs_prefetched_secret");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("shares an in-flight warm-up instead of starting a second request", async () => {
    let resolve!: (response: Response) => void;
    const fetch = vi.fn().mockReturnValue(new Promise<Response>((done) => { resolve = done; }));
    vi.stubGlobal("fetch", fetch);
    mountModal();
    await advance(120);
    openModal();
    await advance(1);
    expect(fetch).toHaveBeenCalledTimes(1);
    await act(async () => { resolve(response("cs_inflight")); });
    expect(screen.getByTestId("wallet-session")).toHaveTextContent("cs_inflight_secret");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("retries a warm-up that failed while the modal was closed", async () => {
    const fetch = vi.fn().mockRejectedValueOnce(new Error("temporary network failure"))
      .mockResolvedValueOnce(response("cs_recovered"));
    vi.stubGlobal("fetch", fetch);
    mountModal();
    await advance(120);
    openModal();
    await advance(1);
    expect(screen.getByTestId("wallet-session")).toHaveTextContent("cs_recovered_secret");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("recovers when the shared warm-up fails after the donor has opened the modal", async () => {
    let reject!: (error: Error) => void;
    const fetch = vi.fn().mockReturnValueOnce(new Promise<Response>((_, fail) => { reject = fail; }))
      .mockResolvedValueOnce(response("cs_retry"));
    vi.stubGlobal("fetch", fetch);
    mountModal();
    await advance(120);
    openModal();
    await advance(1);
    await act(async () => { reject(new Error("failed warm-up")); });
    expect(screen.getByTestId("wallet-session")).toHaveTextContent("cs_retry_secret");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("creates the newly selected amount instead of reusing a cached session with the old amount", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(response("cs_initial")).mockResolvedValueOnce(response("cs_changed"));
    vi.stubGlobal("fetch", fetch);
    mountModal();
    await advance(120);
    openModal();
    await advance(1);
    act(() => { fireEvent.click(screen.getByRole("radio", { name: /\$100\b/ })); });
    await advance(1);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({ amountCents: 10000, currency: "USD", frequency: "monthly" });
    expect(screen.getAllByTestId("wallet-session").map((element) => element.textContent)).toContain("cs_changed_secret");
  });

  it("activates an already-ready cached amount without another request or a loading overlay", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(response("cs_fifty")).mockResolvedValueOnce(response("cs_hundred"));
    vi.stubGlobal("fetch", fetch);
    mountModal();
    await advance(120);
    openModal();
    await advance(1);
    act(() => { fireEvent.click(screen.getByRole("radio", { name: /\$100\b/ })); });
    await advance(1);
    act(() => { fireEvent.click(screen.getByRole("radio", { name: /^\$50(?!\d)/ })); });
    await advance(1);
    expect(fetch).toHaveBeenCalledTimes(2);
    const selectedWallet = screen.getByText("cs_fifty_secret").parentElement!;
    expect(selectedWallet.className).toContain("relative");
    expect(selectedWallet.className).not.toContain("pointer-events-none");
  });

  it("resets a changed amount on close while warming the default wallet for reopening", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(response("cs_reset_default")).mockResolvedValueOnce(response("cs_reset_changed"));
    vi.stubGlobal("fetch", fetch);
    mountModal();
    await advance(121);
    openModal();
    await advance(1);
    act(() => { fireEvent.click(screen.getByRole("radio", { name: /\$100\b/ })); });
    await advance(1);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "Close donation form" })); });
    await advance(151);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const warmWallet = screen.getByTestId("wallet-session");
    expect(warmWallet).toHaveTextContent("cs_reset_default_secret");
    openModal();
    await advance(1);
    expect(screen.getByRole("radio", { name: /^\$50(?!\d)/ })).toBeChecked();
    expect(screen.getByTestId("wallet-session")).toBe(warmWallet);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
