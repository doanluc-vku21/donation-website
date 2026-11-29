// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  consumeDonationModalRequest,
  DONATION_MODAL_OPEN_EVENT,
} from "@/components/donation/donation-modal-events";
import { installMobileDonateTapFallback } from "@/components/donation/mobile-donate-tap-fallback";
import { donationModalBootstrapScript } from "@/lib/donation-modal-bootstrap";

const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) Mobile/15E148";
const messenger = iphone + " [FBAN/MessengerForiOS;FBAV/437.0;FBMD/iPhone]";
const facebook = iphone + " [FBAN/FBIOS;FBAV/494.0;FBMD/iPhone]";

function pointer(target: Element, type: string, options?: PointerEventInit & { at?: number }) {
  const { at = 0, ...init } = options ?? {};
  const event = new PointerEvent(type, {
    bubbles: true, pointerType: "touch", isPrimary: true,
    pointerId: 1, clientX: 60, clientY: 720, ...init,
  });
  Object.defineProperty(event, "timeStamp", { value: at });
  target.dispatchEvent(event);
}

function click(target: Element, detail = 1) {
  return target.dispatchEvent(new MouseEvent("click", {
    bubbles: true, cancelable: true, clientX: 60, clientY: 720, detail,
  }));
}

describe("iPhone Facebook and Messenger Donate tap recovery", () => {
  let button: HTMLButtonElement;
  let child: HTMLElement;
  let share: HTMLElement;
  let openRequested: ReturnType<typeof vi.fn<(event: Event) => void>>;
  let uninstall: (() => void) | undefined;
  let hitTest: ReturnType<typeof vi.fn>;
  let originalHitTest: PropertyDescriptor | undefined;

  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = `
      <button data-donation-trigger>Inline Donate</button>
      <div data-mobile-donate-bar>
        <button data-donation-trigger><span>Donate</span></button>
        <button id="share">Share</button>
      </div>`;
    child = document.querySelector("span")!;
    button = child.closest("button")!;
    share = document.getElementById("share")!;
    originalHitTest = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
    hitTest = vi.fn(() => child);
    Object.defineProperty(document, "elementFromPoint", { configurable: true, value: hitTest });
    openRequested = vi.fn();
    window.addEventListener(DONATION_MODAL_OPEN_EVENT, openRequested);
    window.eval(donationModalBootstrapScript);
  });

  afterEach(() => {
    uninstall?.();
    uninstall = undefined;
    window.removeEventListener(DONATION_MODAL_OPEN_EVENT, openRequested);
    consumeDonationModalRequest();
    if (originalHitTest) Object.defineProperty(document, "elementFromPoint", originalHitTest);
    else Reflect.deleteProperty(document, "elementFromPoint");
    document.body.replaceChildren();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  function install(userAgent = messenger) {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent);
    uninstall = installMobileDonateTapFallback();
  }

  function tap(target = child) {
    pointer(target, "pointerdown");
    pointer(target, "pointerup", { at: 65 });
  }

  it.each([messenger, facebook])("recovers a short tap without click, even during page scrolling (%s)", userAgent => {
    install(userAgent);
    pointer(child, "pointerdown");
    window.dispatchEvent(new Event("scroll"));
    pointer(child, "pointerup", { at: 65, clientX: 62 });
    vi.advanceTimersByTime(374);
    expect(openRequested).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(openRequested).toHaveBeenCalledTimes(1);
  });

  it("lets a native click open immediately and cancels recovery", () => {
    install();
    tap();
    click(child);
    expect(openRequested).toHaveBeenCalledTimes(1);
    vi.runAllTimers();
    expect(openRequested).toHaveBeenCalledTimes(1);
  });

  it("rejects a drag that returns to the button and a canceled touch", () => {
    install();
    pointer(child, "pointerdown");
    pointer(child, "pointermove", { clientY: 698 });
    pointer(child, "pointerup", { at: 65 });
    pointer(child, "pointerdown");
    pointer(child, "pointercancel");
    pointer(child, "pointerup", { at: 65 });
    vi.runAllTimers();
    expect(openRequested).not.toHaveBeenCalled();
  });

  it("rejects release off the button despite pointer capture", () => {
    install();
    pointer(child, "pointerdown");
    hitTest.mockReturnValue(share);
    pointer(child, "pointerup", { at: 65 });
    vi.runAllTimers();
    expect(openRequested).not.toHaveBeenCalled();
  });

  it("rejects a long press, multi-touch, and a button removed before recovery", () => {
    install();
    pointer(child, "pointerdown");
    pointer(child, "pointerup", { at: 301 });
    pointer(child, "pointerdown");
    pointer(share, "pointerdown", { pointerId: 2, isPrimary: false });
    pointer(child, "pointerup", { at: 65 });
    vi.runAllTimers();
    expect(openRequested).not.toHaveBeenCalled();
    tap();
    button.remove();
    vi.runAllTimers();
    expect(openRequested).not.toHaveBeenCalled();
  });

  it("ignores late compatibility events while allowing another tap and keyboard activation", () => {
    install();
    tap();
    vi.advanceTimersByTime(375);
    const backdropMouseDown = new MouseEvent("mousedown", {
      bubbles: true, cancelable: true, detail: 1, clientX: 60, clientY: 720,
    });
    expect(document.body.dispatchEvent(backdropMouseDown)).toBe(false);
    expect(click(child)).toBe(false);
    expect(openRequested).toHaveBeenCalledTimes(1);

    click(child, 0);
    expect(openRequested).toHaveBeenCalledTimes(2);
    tap();
    click(child);
    vi.runAllTimers();
    expect(openRequested).toHaveBeenCalledTimes(3);
  });

  it("ignores share, inline Donate, and mouse gestures", () => {
    install();
    tap(share);
    tap(document.querySelector("button[data-donation-trigger]")!);
    pointer(child, "pointerdown", { pointerType: "mouse" });
    pointer(child, "pointerup", { pointerType: "mouse", at: 65 });
    vi.runAllTimers();
    expect(openRequested).not.toHaveBeenCalled();
  });

  it.each([
    iphone + " Version/26.1 Safari/604.1",
    iphone + " Instagram [FBAV/500]",
    "Mozilla/5.0 (Android) [FB_IAB/FB4A;FBAV/500]",
  ])("leaves other browsers on the regular click path (%s)", userAgent => {
    install(userAgent);
    tap();
    vi.runAllTimers();
    expect(openRequested).not.toHaveBeenCalled();
    click(child);
    expect(openRequested).toHaveBeenCalledTimes(1);
  });
});
