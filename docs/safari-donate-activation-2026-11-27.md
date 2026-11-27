# Safari Donate activation follow-up — 2026-11-27

The user reported that iPhone Safari sometimes needs several Donate taps before
the modal opens, and authorized further fixes. The business owner subsequently
confirmed Safari and said this is the remaining issue. A native iPhone trace is
not available; do not describe desktop/mobile-viewport checks as iPhone proof.

## Reproduced gaps

- The preceding queue only ran inside the React button's `onClick`. A click on
  server-rendered HTML before that handler initialized could not enter the queue.
- Repeated open requests reset the modal to the amount step even if the donor
  had already advanced. This also matters when early activation and hydration
  replay reach the same global listener.
- `openModal` started speculative Stripe initialization before updating the
  modal state. A synchronous initialization failure could prevent opening.

These are application paths verified in regression tests, not proof of every
reported Safari tap failure. A prior live check found all eleven first-party
JavaScript URLs responding HTTP 200 and normal first taps opening the form.

## Changes

- Install a small, inline `beforeInteractive` click-capture listener in the root
  layout. Only enabled, non-inert `button[data-donation-trigger]` controls qualify.
  Save explicit intent on the current window and dispatch the existing modal
  event. The modal consumes the pending intent when it mounts.
- Mark the browser event so the early listener and React handler do not dispatch
  the same click twice. Make modal opening idempotent until the donor closes it,
  preventing later taps or replay from resetting an active form.
- Add `touch-action: manipulation` to the trigger, preserving panning and pinch
  zoom while opting into WebKit's fast-tap behavior. Do not activate on
  `touchend` or suppress scrolling, canceled touches, or keyboard activation.
- Set opening state before speculative payment warm-up, and isolate synchronous
  warm-up exceptions. Existing iOS wallet initialization, instance reuse, amount
  handling, and user-triggered payment confirmation are preserved.

The early listener does not initialize Stripe, create a Checkout Session,
confirm a payment, change tracking, or transmit click data. It does not make a
permanently blocked application bundle functional: pending intent still needs
the modal code to become available.

References:

- [Next.js beforeInteractive](https://nextjs.org/docs/app/api-reference/components/script#beforeinteractive)
- [WebKit fast tapping and touch-action](https://webkit.org/blog/5610/more-responsive-tapping-on-ios/)

## Validation and release scope

- 84 focused checks passed, including nine new cases for native clicks before
  React, nested SVG activation, keyboard activation, duplicate capture,
  disabled/inert controls, canceled touches, repeated open events, and warm-up
  exceptions. Existing wallet/payment checks in those files also passed.
- Full suite: 623 passed, seven failed. The seven failure names exactly match
  the previously verified baseline in unchanged campaign-page, campaign-story,
  and DonationPanel tests; no full-suite pass is claimed.
- Lint with zero warnings, TypeScript checks and the production build passed.
  The build used isolated placeholder configuration. Production verification
  remains separate from those local checks.
- Authorized target: `darklife/donation-website`, `main`, Production and its
  existing aliases. Baseline source is `814f8a7`; rollback deployment is
  `9JR7ZkuFXQRjuJZWzXZGHBNiibKa`.
- No database, payment settings, customer records, subscription amounts, or
  webhook/CAPI behavior are changed. No real charge or donor email is used.

Private test reports and live-check evidence belong in
`.local/safari-donate-2026-11-27/`.
