import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DonateTrace } from "@/components/donation/donate-trace";
import { donationModalBootstrapScript } from "@/lib/donation-modal-bootstrap";
import { DONATION_MODAL_OPEN_EVENT } from "@/components/donation/donation-modal-events";

describe("Donate trace", () => {
  it("uploads timing only after the tester starts and includes a missed-tap marker", async () => {
    vi.useFakeTimers();
    const send = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", send);
    try {
      const { container } = render(<DonateTrace locale="en" reportToken={"a".repeat(64)} />);
      const summary = container.querySelector("summary")!;
      fireEvent.click(summary);
      act(() => { vi.advanceTimersByTime(1000); });
      expect(send).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole("button", { name: "Start test and send timing" }));
      fireEvent.click(summary);
      fireEvent.click(screen.getByRole("button", { name: "First tap didn’t open" }));
      await act(async () => { await vi.advanceTimersByTimeAsync(400); });

      expect(send).toHaveBeenCalledExactlyOnceWith("/api/diagnostics/donate-trace", expect.objectContaining({
        method: "POST", credentials: "omit", keepalive: true,
      }));
      const [, request] = send.mock.calls[0];
      const report = JSON.parse(String(request?.body));
      expect(report.lines).toEqual([
        expect.stringContaining("ready earlyClickCapture="),
        expect.stringContaining("test:started"),
        expect.stringContaining("test:first-tap-missed"),
      ]);
      expect(screen.getByRole("status")).toHaveTextContent("Timing sent");
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it("separates a canceled touch from a delivered click and a visible modal", async () => {
    new Function(donationModalBootstrapScript)();
    render(<>
      <DonateTrace locale="en" />
      <div data-mobile-donate-bar>
        <button data-donation-trigger>Donate</button>
      </div>
      <section role="dialog" aria-labelledby="donation-modal-title" aria-modal="false">
        <h2 id="donation-modal-title">Donation</h2>
      </section>
    </>);
    const button = screen.getByRole("button", { name: "Donate" });
    const output = screen.getByLabelText<HTMLTextAreaElement>("Donate trace");
    const touch = { identifier: 1, clientX: 10, clientY: 10 };
    fireEvent.scroll(document);
    fireEvent.touchStart(button, { changedTouches: [touch] });
    fireEvent.touchCancel(document.body, { changedTouches: [touch] });
    expect(output.value).toMatch(/touchstart sticky target=donate sinceScroll=\d+ms/);
    expect(output.value).toContain("touchcancel sticky target=other");
    expect(output.value).not.toContain("modal:request");

    fireEvent.click(button);
    const click = output.value.indexOf("click sticky target=donate");
    const request = output.value.indexOf("modal:request");
    expect(click).toBeGreaterThan(-1);
    expect(request).toBeGreaterThan(click);
    expect(output.value).not.toContain("modal:opened");

    await act(async () => {
      screen.getByRole("dialog").setAttribute("aria-modal", "true");
    });
    expect(output.value.indexOf("modal:opened")).toBeGreaterThan(request);
  });

  it("captures the hit, button geometry and scroll state only during an opted-in test", async () => {
    vi.useFakeTimers();
    const send = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", send);
    vi.stubGlobal("scrollY", 514.2);
    vi.stubGlobal("visualViewport", { offsetLeft: 0, offsetTop: 3.5, width: 390, height: 791 });
    const originalHitTest = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
    const now = vi.spyOn(performance, "now").mockReturnValue(0);
    try {
      const { rerender, container } = render(<>
        <DonateTrace key="local" locale="en" />
        <div data-mobile-donate-bar><button data-donation-trigger>Donate</button></div>
        <button>Page content</button>
      </>);
      const page = screen.getByRole("button", { name: "Page content" });
      const donate = screen.getByRole("button", { name: "Donate" });
      const hitTest = vi.fn(() => donate);
      Object.defineProperty(document, "elementFromPoint", { configurable: true, value: hitTest });
      vi.spyOn(donate, "getBoundingClientRect").mockReturnValue(new DOMRect(12.25, 690, 156, 50));
      const touch = { identifier: 1, clientX: 25.4, clientY: 712.6 };
      fireEvent.touchStart(page, { changedTouches: [touch] });
      expect(hitTest).not.toHaveBeenCalled();
      expect(screen.getByLabelText<HTMLTextAreaElement>("Donate trace").value).not.toContain("probe:");

      rerender(<>
        <DonateTrace key="signed" locale="en" reportToken={`${"1".repeat(10)}.${"a".repeat(64)}`} />
        <div data-mobile-donate-bar><button data-donation-trigger>Donate</button></div>
        <button>Page content</button>
      </>);
      fireEvent.click(container.querySelector("summary")!);
      fireEvent.touchStart(page, { changedTouches: [touch] });
      expect(hitTest).not.toHaveBeenCalled();
      expect(send).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole("button", { name: "Start test and send timing" }));
      fireEvent.scroll(document);
      now.mockReturnValue(48);
      fireEvent.touchStart(page, { changedTouches: [touch] });
      expect(hitTest).toHaveBeenCalledWith(25.4, 712.6);
      now.mockReturnValue(220);
      fireEvent.touchEnd(page, { changedTouches: [touch] });
      fireEvent.click(container.querySelector("summary")!);
      fireEvent.click(screen.getByRole("button", { name: "First tap didn’t open" }));
      await act(async () => { await vi.advanceTimersByTimeAsync(400); });

      const [, request] = send.mock.calls[0];
      const { lines } = JSON.parse(String(request?.body));
      expect(lines.filter((line: string) => line.includes("probe:"))).toEqual([
        "48ms probe:touchstart point=25,713 dom=page hit=sticky-donate donate=12,690,156,50 scroll=active sinceScroll=48ms y=514 viewport=0,4,390,791",
        "220ms probe:touchend point=25,713 dom=page hit=sticky-donate donate=12,690,156,50 scroll=idle sinceScroll=220ms y=514 viewport=0,4,390,791",
      ]);
      expect(lines).toContain("220ms test:first-tap-missed");
    } finally {
      if (originalHitTest) Object.defineProperty(document, "elementFromPoint", originalHitTest);
      else Reflect.deleteProperty(document, "elementFromPoint");
      now.mockRestore();
      vi.restoreAllMocks();
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it("clears the trace and detaches its observers when disabled", () => {
    const { unmount, container } = render(<DonateTrace locale="en" />);
    fireEvent.click(container.querySelector("summary")!);
    fireEvent.scroll(document);
    const output = screen.getByLabelText<HTMLTextAreaElement>("Donate trace");
    expect(output.value).toContain("scroll:start");

    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(output.value).toMatch(/^0ms ready [^\n]+$/);
    const detach = vi.spyOn(AbortController.prototype, "abort");
    unmount();
    expect(detach).toHaveBeenCalled();
    window.dispatchEvent(new Event(DONATION_MODAL_OPEN_EVENT));
    expect(output.value).not.toContain("modal:request");
    detach.mockRestore();
  });
});
