import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { donationModalBootstrapScript } from "@/lib/donation-modal-bootstrap";
import { consumeDonationModalRequest, DONATION_MODAL_OPEN_EVENT } from "@/components/donation/donation-modal-events";
import { DonationModalTrigger } from "@/components/donation/donation-modal-trigger";

beforeAll(() => { new Function(donationModalBootstrapScript)(); });
beforeEach(() => { consumeDonationModalRequest(); });
afterEach(() => { consumeDonationModalRequest(); vi.restoreAllMocks(); });

describe("Donate intent before React initializes", () => {
  it("remembers a real DOM button click with no React handler attached", () => {
    const button = document.createElement("button");
    button.setAttribute("data-donation-trigger", "");
    document.body.appendChild(button);
    button.click();
    expect(consumeDonationModalRequest()).toBe(true);
    expect(consumeDonationModalRequest()).toBe(false);
    button.remove();
  });

  it("handles nested icon clicks once even when the React handler is attached", () => {
    const dispatch = vi.spyOn(window, "dispatchEvent");
    render(<DonationModalTrigger locale="en" />);
    const button = screen.getByRole("button", { name: "Donate" });
    fireEvent.click(button.querySelector("svg")!);
    expect(dispatch.mock.calls.filter(([event]) => event.type === DONATION_MODAL_OPEN_EVENT)).toHaveLength(1);
    expect(consumeDonationModalRequest()).toBe(true);
    expect(button).toHaveClass("touch-manipulation");
  });

  it("retains keyboard activation without duplicate opens", () => {
    const dispatch = vi.spyOn(window, "dispatchEvent");
    render(<DonationModalTrigger locale="en" />);
    fireEvent.click(screen.getByRole("button", { name: "Donate" }), { detail: 0 });
    expect(dispatch.mock.calls.filter(([event]) => event.type === DONATION_MODAL_OPEN_EVENT)).toHaveLength(1);
    expect(consumeDonationModalRequest()).toBe(true);
  });

  it("does not interpret a scroll or canceled touch as a donation request", () => {
    render(<DonationModalTrigger locale="en" />);
    const button = screen.getByRole("button", { name: "Donate" });
    fireEvent.touchStart(button);
    fireEvent.touchMove(button);
    fireEvent.touchCancel(button);
    fireEvent.touchEnd(button);
    expect(consumeDonationModalRequest()).toBe(false);
  });

  it("ignores unrelated, disabled and inert controls", () => {
    const container = document.createElement("div");
    container.innerHTML = '<button>Other</button><button data-donation-trigger disabled>Disabled</button><div inert><button data-donation-trigger>Hidden</button></div>';
    document.body.appendChild(container);
    for (const button of container.querySelectorAll("button")) fireEvent.click(button);
    expect(consumeDonationModalRequest()).toBe(false);
    container.remove();
  });

  it("does not install duplicate capture listeners", () => {
    new Function(donationModalBootstrapScript)();
    const dispatch = vi.spyOn(window, "dispatchEvent");
    render(<DonationModalTrigger locale="en" />);
    fireEvent.click(screen.getByRole("button", { name: "Donate" }));
    expect(dispatch.mock.calls.filter(([event]) => event.type === DONATION_MODAL_OPEN_EVENT)).toHaveLength(1);
  });
});
