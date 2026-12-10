# Stripe reuse-agreement text hidden on monthly donations — 2026-12-10

## Request

The owner asked to remove Stripe's sentence "By providing your card
information, you allow MEAL SUPPORT INC to charge your card for future
payments…" from monthly donations.

## Change

- Every monthly (subscription) Checkout Session now sets
  `consent_collection.payment_method_reuse_agreement.position: "hidden"`.
  This covers the card form (`/api/stripe/checkout`), Apple Pay / Google Pay
  (`/api/stripe/express-checkout`) and hosted Checkout
  (`/api/stripe/hosted-checkout`). One-time sessions are unchanged.
- Stripe says that once its text is hidden, the merchant is responsible for
  the recurring-payment disclosure. Every monthly payment surface therefore
  shows the site's own sentence, "You authorize a monthly donation of {amount}
  until canceled. Cancel anytime.", in five languages:
  - The card form already showed it (`PaymentElement` with `terms.card:
    "never"`).
  - It now also appears under the Apple Pay / Google Pay buttons.
  - Hosted Checkout shows it as `custom_text.submit.message`.
- The translations moved to `lib/monthly-authorization.ts`, so the server route
  and the client components share one copy.

Hiding the text has no effect on amounts, fees, webhooks, Meta events or the
Stripe Session lifecycle.

## Validation

- `tests/unit/monthly-reuse-agreement.test.ts`:
  - Monthly sessions on all three routes hide the agreement.
  - Hosted Checkout carries the authorization text.
  - One-time card and wallet sessions are unchanged.
  - Three of these tests fail without the route change.
- `npm run typecheck` passes.
- `eslint --max-warnings 0` passes on the changed files.
- `npm run build` passes with placeholder credentials.
- Full suite: 688 passed and 5 failed. The 5 failing tests (`campaign-page`,
  `campaign-story`, `donation-panel`) are the same 5 that fail on a clean
  `HEAD`.

**Not verified here:** how Stripe renders the hidden setting in live
`ui_mode: "elements"` sessions. No live Stripe request was made. After
deployment, start one monthly donation with each method and stop before
paying. Check two things:
- Stripe's sentence is gone.
- The site's monthly sentence is visible.
