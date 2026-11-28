import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DonateTrace } from "@/components/donation/donate-trace";
import { donationModalBootstrapScript } from "@/lib/donation-modal-bootstrap";
import { DONATION_MODAL_OPEN_EVENT } from "@/components/donation/donation-modal-events";

describe("Donate trace", () => {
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
