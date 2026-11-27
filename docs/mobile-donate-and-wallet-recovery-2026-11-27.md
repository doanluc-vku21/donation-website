# Mobile donation entry and wallet recovery — 2026-11-27

## Evidence and scope

The user supplied `IMG_9721.MP4` (13.2 seconds) and `IMG_9726.MP4`
(30.67 seconds). One-second frame samples were extracted locally with
AVFoundation; recordings and images remain under ignored `.local/`.

- The first recording shows downward reading through the Gaza campaign. Its
  bottom Donate/Share bar appears briefly near 11 seconds and disappears again.
  The existing scroll listener deliberately translated the bar off screen and
  disabled pointer events during downward scrolling. This is a confirmed code
  behavior that conflicts with the requested persistent donation entry.
- The second recording shows the wallet loading indicator until approximately
  23 seconds, then the real Apple Pay button appears. It does not show a card
  button tap, wallet authorization, or a network trace. Its delay cannot be
  attributed specifically to the application request, Stripe SDK, wallet
  detection, or the user's network from the recording alone.
- The address bars show only the domain. The six descending one-time presets
  resemble `/help-gaza`, but the exact recording URL is not confirmed.

## Changes

- Keep the mobile donation bar visible and interactive once the inline donation
  block passes above the viewport, regardless of scroll direction or speed.
  Hide it again when the inline block becomes visible. Existing page bottom
  padding, desktop behavior, and share/progress controls remain in place.
- Preserve an explicit Donate request made before the separate modal listener
  hydrates. Replay that request after the listener mounts and consume it once.
  This repairs a reproduced early-click path; it does not establish that every
  failed tap in the original report had that cause.
- Give shared wallet warm-up and foreground Session requests a 15-second
  deadline, covering both fetch and response-body reading. Cancel obsolete
  requests, expire failed cache entries, and ignore late results. A failed
  warm-up retains the existing single foreground recovery attempt; further
  retries require an explicit Retry wallet click. No payment is confirmed by
  these requests, timeouts, or retries.
- If wallet initialization remains pending for eight seconds, replace the
  short-wait hint with localized guidance that card payment is available below.
  Preserve the existing wallet instance and accept late availability without
  recreating it. Leave unsupported-wallet and confirmation behavior intact.
- Show localized request-failure and retry controls in all five supported
  languages. Reserve sufficient loading height so the longer hint does not
  overlap the card button.

The earlier, uncommitted monthly card-authorization copy change is retained.
No payment settings, subscriptions, amounts, webhook logic, or Meta settings
were changed in this investigation.

## Validation

- 286 related checks passed across ten files in the final full-suite run,
  covering sticky entry, early modal intent, wallet warm-up, timeouts, explicit
  retry, late responses, late wallet availability, amount/currency changes,
  monthly/one-time card flows, wallet confirmation, and webhook amount handling.
- Full suite: 614 passed, seven failed. The same seven failures were reproduced
  using an untouched archive of current HEAD `f2b1237`, with the same installed
  dependencies and isolated test publishable-key placeholder. They concern
  missing App Router context (two), campaign-story expectations (two), and
  DonationPanel default-selection expectations (three).
- ESLint with zero warnings, TypeScript checking, and production build passed.
  The build used isolated placeholder configuration, not production credentials.
- During the initial investigation, no live Session, charge, donor email,
  production write, commit, push, or deployment was performed.
  Native iPhone/Safari verification remains necessary;
  mocked tests and a successful build do not establish a wallet speed gain.

## Authorized release

The user subsequently authorized committing, pushing, deploying both these
fixes and the earlier monthly card-authorization copy change, then testing the
deployment. Before the push, the Vercel dashboard confirmed:

- Project: `darklife/donation-website`, connected to this repository's `main`.
- Current Production source: `f2b12371f307d9d2bc102265e5deb11f7ca4f730`.
- Rollback deployment: `3kQXJPL1BR5xySGRoFe4rVxV3jhP`.
- Production aliases include `donate.mealsupport.org` and `foodhope.org`.

Deployment completion and live behavior must be verified separately from the
local checks above. No real charge is needed for the planned UI verification.

Private frame sheets, JSON test reports, and the baseline archive are in
`.local/mobile-donate-2026-11-27/` and are not application source.
