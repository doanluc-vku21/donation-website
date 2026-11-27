import { DONATION_MODAL_OPEN_EVENT } from "@/components/donation/donation-modal-events";

// Capture explicit Donate clicks before React has attached the button handler.
// Store only intent; never start Stripe or confirm a payment from this script.
export const donationModalBootstrapScript = `(() => {
  if (window.__mealSupportDonationCaptureInstalled) return;
  window.__mealSupportDonationCaptureInstalled = true;
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.__mealSupportDonationHandled) return;
    const target = event.target instanceof Element ? event.target : null;
    const button = target && target.closest("button[data-donation-trigger]");
    if (!button || button.disabled || button.closest("[inert]")) return;
    event.__mealSupportDonationHandled = true;
    window.__mealSupportDonationOpenPending = true;
    window.dispatchEvent(new Event(${JSON.stringify(DONATION_MODAL_OPEN_EVENT)}));
  }, true);
})();`;
