export const DONATION_MODAL_OPEN_EVENT =
  "meal-support:open-donation-modal";

declare global {
  interface Window {
    __mealSupportDonationOpenPending?: boolean;
    __mealSupportDonationCaptureInstalled?: boolean;
  }
}

type DonationActivationEvent = Event & { __mealSupportDonationHandled?: boolean };

// A hydrated trigger can be tapped before the separate modal hydrates. Keep
// that explicit intent until its listener mounts instead of dropping the tap.
let pendingOpen = false;

export function requestDonationModal(event?: Event) {
  const activation = event as DonationActivationEvent | undefined;
  // The early native listener and React may see the very same browser click.
  if (activation?.__mealSupportDonationHandled) return;
  if (activation) activation.__mealSupportDonationHandled = true;
  pendingOpen = true;
  window.__mealSupportDonationOpenPending = true;
  window.dispatchEvent(new Event(DONATION_MODAL_OPEN_EVENT));
}

export function consumeDonationModalRequest(): boolean {
  const pending = pendingOpen || window.__mealSupportDonationOpenPending === true;
  pendingOpen = false;
  window.__mealSupportDonationOpenPending = false;
  return pending;
}
