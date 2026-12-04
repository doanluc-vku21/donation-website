import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ImgHTMLAttributes } from "react";
import { MonthlySupporterProgress } from "@/components/campaign/monthly-supporter-progress";
import { CampaignDonateCard } from "@/components/campaign/campaign-donate-card";
import { MobileCampaignHero } from "@/components/campaign/mobile-campaign-hero";
import { MobileDonateBar } from "@/components/donation/mobile-donate-bar";
import { sampleCampaign } from "@/lib/sample-data";

vi.mock("next/image", () => ({
  default: ({ alt, priority, ...props }: ImgHTMLAttributes<HTMLImageElement> & { priority?: boolean }) => {
    void priority;
    // eslint-disable-next-line @next/next/no-img-element
    return <img {...props} alt={alt} />;
  },
}));
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("monthly supporter progress", () => {
  it("matches the reference count, percentage, goal, and invitation", () => {
    render(<MonthlySupporterProgress progress={{ count: 74, goal: 100 }} locale="en" />);
    expect(screen.getByText("74 Monthly Supporters")).toBeVisible();
    expect(screen.getByText("74%")).toBeVisible();
    expect(screen.getByText("of our 100 supporter goal")).toBeVisible();
    expect(screen.getByText("Join us in helping more people like Akram")).toBeVisible();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "74");
  });

  it.each([[0, "0"], [1, "1"], [100, "100"], [140, "100"]])("keeps %s supporters accessible even beyond the goal", (count, percent) => {
    render(<MonthlySupporterProgress progress={{ count, goal: 100 }} locale="en" />);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", percent);
    expect(screen.getByText(`${count} ${count === 1 ? "Monthly Supporter" : "Monthly Supporters"}`)).toBeVisible();
  });

  it("does not show an unavailable count as zero or as a fabricated 74", () => {
    render(<MonthlySupporterProgress progress={{ count: null, goal: 100 }} locale="en" />);
    expect(screen.getByText("Supporter count is temporarily unavailable.")).toBeVisible();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.queryByText(/74|0%/)).not.toBeInTheDocument();
  });

  const props = { campaign: { ...sampleCampaign, supporterProgress: { count: 74, goal: 100 } },
    content: { _id: "akram", slug: "akram-shake", title: "Akram monthly" }, locale: "en" as const,
    currency: "USD" as const, exchangeRate: 1 };

  it.each([CampaignDonateCard, MobileCampaignHero])("replaces amount progress on desktop and inline mobile surfaces", (Component) => {
    render(<Component {...props} />);
    expect(screen.getByText("74 Monthly Supporters")).toBeVisible();
    expect(screen.queryByText(/raised|\$100,000/)).not.toBeInTheDocument();
  });

  it("also replaces amount progress in the mobile sticky donation bar", () => {
    let intersection!: IntersectionObserverCallback;
    vi.stubGlobal("IntersectionObserver", class {
      constructor(callback: IntersectionObserverCallback) { intersection = callback; }
      observe() {}
      disconnect() {}
    });
    render(<><div id="mobile-inline-donate" /><MobileDonateBar {...props} /></>);
    act(() => { intersection([{ isIntersecting: false, boundingClientRect: { bottom: -1 } } as IntersectionObserverEntry], {} as IntersectionObserver); });
    expect(screen.getByText("74 Monthly Supporters")).toBeVisible();
    expect(screen.queryByText(/raised/)).not.toBeInTheDocument();
  });

  it("keeps Donate reachable during slow downward scrolling, at the bottom, and while scrolling up", () => {
    let intersection!: IntersectionObserverCallback;
    vi.stubGlobal("IntersectionObserver", class {
      constructor(callback: IntersectionObserverCallback) { intersection = callback; }
      observe() {}
      disconnect() {}
    });
    render(<><div id="mobile-inline-donate" /><MobileDonateBar {...props} /></>);
    act(() => { intersection([{ isIntersecting: false, boundingClientRect: { bottom: -1 } } as IntersectionObserverEntry], {} as IntersectionObserver); });

    const bar = document.querySelector("[data-mobile-donate-bar]");
    expect(bar).not.toBeNull();

    const scrollTo = (value: number) => {
      Object.defineProperty(window, "scrollY", { value, configurable: true, writable: true });
      act(() => { window.dispatchEvent(new Event("scroll")); });
    };

    scrollTo(400);
    for (let y = 401; y <= 480; y += 2) scrollTo(y);
    expect(screen.getByRole("button", { name: "Donate" })).toBeVisible();
    expect(bar!.className).not.toContain("pointer-events-none");
    expect(bar!.className).not.toContain("translate-y-[130%]");

    scrollTo(2400);
    expect(screen.getByRole("button", { name: "Donate" })).toBeVisible();

    scrollTo(320);
    expect(bar!.className).not.toContain("translate-y-[130%]");

    // The inline button becomes available again when scrolling back to it.
    act(() => { intersection([{ isIntersecting: true, boundingClientRect: { bottom: 300 } } as IntersectionObserverEntry], {} as IntersectionObserver); });
    expect(document.querySelector("[data-mobile-donate-bar]")).toBeNull();
  });

  it("preserves amount progress when a page has no supporter goal", () => {
    render(<CampaignDonateCard {...props} campaign={sampleCampaign} />);
    expect(screen.queryByText(/Monthly Supporters/)).not.toBeInTheDocument();
    expect(screen.getByText(/raised/)).toBeVisible();
  });

  it.each([
    ["Safari", "Version/26.1 Mobile/15E148 Safari/604.1"],
    ["Messenger", "Mobile/15E148 [FBAN/MessengerForiOS;FBAV/437.0]"],
    ["Facebook", "Mobile/15E148 [FBAN/FBIOS;FBAV/494.0]"],
  ])("keeps the fixed bar outside clipping ancestors and follows %s toolbar changes", (_browser, ua) => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(`Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 ${ua}`);
    vi.spyOn(navigator, "platform", "get").mockReturnValue("iPhone");
    const viewport = Object.assign(new EventTarget(), { height: 760, offsetTop: 0, scale: 1 });
    vi.stubGlobal("visualViewport", viewport);
    vi.stubGlobal("innerHeight", 844);
    let intersection!: IntersectionObserverCallback;
    vi.stubGlobal("IntersectionObserver", class {
      constructor(callback: IntersectionObserverCallback) { intersection = callback; }
      observe() {}
      disconnect() {}
    });
    const { unmount } = render(<main style={{ overflowX: "hidden", transform: "translateZ(0)" }}>
      <div id="mobile-inline-donate" /><MobileDonateBar {...props} />
    </main>);
    act(() => { intersection([{ isIntersecting: false, boundingClientRect: { bottom: -1 } } as IntersectionObserverEntry], {} as IntersectionObserver); });
    const bar = document.querySelector("[data-mobile-donate-bar]");
    expect(bar?.parentElement).toBe(document.body);
    expect(bar).toHaveStyle({ bottom: "132px" });
    act(() => { viewport.height = 844; viewport.dispatchEvent(new Event("resize")); });
    expect(document.querySelector("[data-mobile-donate-bar]")).toBe(bar);
    expect(bar).toHaveStyle({ bottom: "48px" });
    act(() => { viewport.height = 760; viewport.offsetTop = 24; viewport.dispatchEvent(new Event("scroll")); });
    expect(bar).toHaveStyle({ bottom: "108px" });
    unmount();
    expect(document.querySelector("[data-mobile-donate-bar]")).toBeNull();
  });

  it("keeps the fixed bar close to the bottom when the layout viewport is far taller than the visible one", () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Version/26.1 Mobile/15E148 Safari/604.1");
    vi.spyOn(navigator, "platform", "get").mockReturnValue("iPhone");
    const viewport = Object.assign(new EventTarget(), { height: 620, offsetTop: 0, scale: 1 });
    vi.stubGlobal("visualViewport", viewport);
    vi.stubGlobal("innerHeight", 932);
    let intersection!: IntersectionObserverCallback;
    vi.stubGlobal("IntersectionObserver", class {
      constructor(callback: IntersectionObserverCallback) { intersection = callback; }
      observe() {}
      disconnect() {}
    });
    render(<main><div id="mobile-inline-donate" /><MobileDonateBar {...props} /></main>);
    act(() => { intersection([{ isIntersecting: false, boundingClientRect: { bottom: -1 } } as IntersectionObserverEntry], {} as IntersectionObserver); });
    expect(document.querySelector("[data-mobile-donate-bar]")).toHaveStyle({ bottom: "48px" });
    act(() => { viewport.height = 836; viewport.dispatchEvent(new Event("resize")); });
    expect(document.querySelector("[data-mobile-donate-bar]")).toHaveStyle({ bottom: "144px" });
  });

  it("supports Arabic direction and translated copy", () => {
    const { container } = render(<MonthlySupporterProgress progress={{ count: 74, goal: 100 }} locale="ar" />);
    expect(container.firstChild).toHaveAttribute("dir", "rtl");
    expect(screen.getByText(/داعمون شهريون/)).toBeVisible();
  });
});
