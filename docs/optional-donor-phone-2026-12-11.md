# Optional donor phone number — 2026-12-11

Meal Support asked for a phone number on the donation form. It is optional:
donors can leave it empty, and an entry is only rejected when it is clearly not
a phone number (fewer than 7 or more than 15 digits, or letters).

- `lib/donor-phone.ts` normalizes the number: digits only, with a leading `+`
  when the donor typed `+` or `00`. No country code is ever guessed.
- The donor form (`components/donation/donation-flow.tsx`) shows the field
  under email in all five languages and sends it with the donor details.
- `/api/donation-attempt` (embedded card checkout), `/api/stripe/checkout` and
  `/api/stripe/hosted-checkout` store it as `donor_phone` in the Checkout
  Session metadata. The existing webhook already saves `donor_phone` to the
  donor record, and Meta CAPI already hashes it when it carries a country code.
- Wallet (Apple Pay / Google Pay) donations do not show the form, so they are
  unchanged.

No database schema, Stripe setting or environment variable changes. Unit tests
for the normalizer were added; they were written without a local install, so run
`npm test` before relying on them.
