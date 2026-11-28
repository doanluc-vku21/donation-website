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
