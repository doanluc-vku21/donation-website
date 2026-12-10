import type { Locale } from "@/lib/i18n";

/*
 * The donor-facing authorization for a monthly donation. Stripe's own
 * payment-method reuse agreement ("By providing your card information, you
 * allow ... to charge your card for future payments") is hidden on monthly
 * Checkout Sessions, so every monthly payment surface shows this instead:
 * the card form, the Apple Pay / Google Pay buttons and hosted Checkout.
 * It names the amount, the monthly frequency and how to stop.
 */
const monthlyAuthorizationText: Record<Locale, string> = {
  en: "You authorize a monthly donation of {amount} until canceled. Cancel anytime.",
  fr: "Vous autorisez un don mensuel de {amount} jusqu’à résiliation. Annulation à tout moment.",
  de: "Sie autorisieren eine monatliche Spende von {amount} bis zur Kündigung. Jederzeit kündbar.",
  es: "Autorizas una donación mensual de {amount} hasta que la canceles. Puedes cancelar en cualquier momento.",
  ar: "أنت تفوّض تبرعًا شهريًا بقيمة {amount} حتى الإلغاء. يمكنك الإلغاء في أي وقت.",
};

export function getMonthlyAuthorizationText(locale: Locale, amountLabel: string): string {
  return monthlyAuthorizationText[locale].replace("{amount}", amountLabel);
}

/** Hides Stripe's reuse-agreement text on a monthly Checkout Session. */
export const hiddenPaymentMethodReuseAgreement = {
  consent_collection: {
    payment_method_reuse_agreement: { position: "hidden" as const },
  },
};
