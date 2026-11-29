import {
  DONATION_MODAL_OPEN_EVENT,
  requestDonationModal,
} from "@/components/donation/donation-modal-events";
import { isIPhoneFacebookOrMessenger } from "@/lib/mobile-donate-viewport";

const donateButtonSelector = "[data-mobile-donate-bar] button[data-donation-trigger]";
const tapSlop = 8;
const maxTapDuration = 300;
// Allow the browser's compatibility click to arrive before recovering the tap.
const clickGracePeriod = 375;
const lateClickWindow = 1000;

type Point = Pick<MouseEvent, "clientX" | "clientY">;
type Tap = Point & {
  button: HTMLButtonElement;
  pointerId: number;
  timeStamp: number;
};

function getDonateButton(target: EventTarget | null) {
  return target instanceof Element
    ? target.closest<HTMLButtonElement>(donateButtonSelector)
    : null;
}

function withinTapSlop(a: Point, b: Point) {
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) <= tapSlop;
}

function canActivate(button: HTMLButtonElement) {
  return button.isConnected && !button.matches(":disabled") && !button.closest("[inert]");
}

export function installMobileDonateTapFallback() {
  if (!isIPhoneFacebookOrMessenger(navigator.userAgent)) return;

  const listeners = new AbortController();
  const capture = { capture: true, signal: listeners.signal };
  let tap: Tap | undefined;
  let pending: number | undefined;
  let recovered: { button: HTMLButtonElement; point: Point; expires: number } | undefined;

  function cancelPending() {
    window.clearTimeout(pending);
    pending = undefined;
  }

  function resetGesture() {
    tap = undefined;
    recovered = undefined;
    cancelPending();
  }

  window.addEventListener("pointerdown", (event) => {
    resetGesture();
    if (event.pointerType !== "touch" || !event.isPrimary || event.button !== 0) return;
    const button = getDonateButton(event.target);
    if (!button || !canActivate(button)) return;
    const { pointerId, clientX, clientY, timeStamp } = event;
    tap = { button, pointerId, clientX, clientY, timeStamp };
  }, capture);

  window.addEventListener("pointermove", (event) => {
    if (tap?.pointerId === event.pointerId && !withinTapSlop(tap, event)) {
      tap = undefined;
    }
  }, capture);

  window.addEventListener("pointerup", (event) => {
    if (tap?.pointerId !== event.pointerId) return;
    const { button, timeStamp } = tap;
    const isShortTap = withinTapSlop(tap, event) && event.timeStamp - timeStamp <= maxTapDuration;
    tap = undefined;
    // Implicit touch capture can report the original target after the button
    // or the finger has moved. Check what's actually under the release point.
    const point = { clientX: event.clientX, clientY: event.clientY };
    if (!isShortTap || getDonateButton(document.elementFromPoint(point.clientX, point.clientY)) !== button) return;

    pending = window.setTimeout(() => {
      pending = undefined;
      if (document.hidden || !canActivate(button)) return;
      recovered = { button, point, expires: performance.now() + lateClickWindow };
      requestDonationModal();
    }, clickGracePeriod);
  }, capture);

  function suppressLateActivation(event: MouseEvent) {
    if (!recovered || performance.now() > recovered.expires || event.detail === 0) return;
    if (getDonateButton(event.target) !== recovered.button && !withinTapSlop(recovered.point, event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  // A late compatibility mousedown can also hit the newly opened backdrop.
  window.addEventListener("mousedown", suppressLateActivation, capture);
  window.addEventListener("click", (event) => {
    cancelPending();
    suppressLateActivation(event);
  }, capture);
  window.addEventListener("pointercancel", resetGesture, capture);
  window.addEventListener("pagehide", resetGesture, capture);
  document.addEventListener("visibilitychange", resetGesture, capture);
  window.addEventListener(DONATION_MODAL_OPEN_EVENT, cancelPending, capture);

  return () => {
    resetGesture();
    listeners.abort();
  };
}
