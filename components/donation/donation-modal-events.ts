export const DONATION_MODAL_OPEN_EVENT =
  "meal-support:open-donation-modal";

// A hydrated trigger can be tapped before the separate modal hydrates. Keep
// that explicit intent until its listener mounts instead of dropping the tap.
let pendingOpen = false;

export function requestDonationModal() {
  pendingOpen = true;
  window.dispatchEvent(new Event(DONATION_MODAL_OPEN_EVENT));
}

export function consumeDonationModalRequest(): boolean {
  const pending = pendingOpen;
  pendingOpen = false;
  return pending;
}
