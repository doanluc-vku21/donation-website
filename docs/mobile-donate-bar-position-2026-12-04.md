# Mobile Donate bar floated too high — 2026-12-04

## Reported issue

The owner's iPhone screenshot (the `/help-gaza` campaign in Safari, reached
from WhatsApp) showed the floating Donate/Share bar roughly two thirds of the
way down the screen, covering the "Clean Water & Basic Necessities" section,
with the message "修复位置太靠上" (the position is too high). The bar should sit
just above the browser's bottom toolbar.

## Cause

`components/donation/mobile-donate-bar.tsx` positions the bar with

```
bottom = IOS_DONATE_BOTTOM_INSET + (innerHeight - visualViewport.height - visualViewport.offsetTop)
```

That second term was added on 2026-11-28 to compensate for a Safari toolbar
that was assumed to overlay the page. It has no upper bound. On the reported
device the layout viewport measured far taller than the visible viewport
(roughly 280 CSS pixels in the screenshot), so the bar was lifted by the full
gap plus the 48-pixel inset. No browser toolbar is that tall; the measurement
came from the viewport, not from real chrome.

## Change

- `lib/mobile-donate-viewport.ts` adds `MAX_TOOLBAR_OCCLUSION = 96`. A measured
  gap at or below that value is still treated as browser chrome. Anything
  larger is a viewport artifact (keyboard, stale snapshot during a toolbar
  animation, or another WebKit quirk) and is ignored, so the bar returns to the
  48-pixel inset near the bottom edge.
- `components/donation/mobile-donate-bar.tsx` also recomputes on
  `orientationchange` and `pageshow`, so a stale measurement clears without a
  reload.
- The 48-pixel base inset from the Safari tap-region work is unchanged, as are
  the portal, visibility rule, progress/supporter surfaces, footer spacer,
  Donate activation, share menu and payment behavior.

## Validation

- `npm run typecheck` passed.
- `npx eslint --max-warnings 0` passed on the changed source and test files.
- New cases: layout/visual gaps of 312 and 296 CSS pixels keep the bar at
  `48px`; gaps of 96 and 97 pixels split exactly at the new limit (`144px` vs
  `48px`); a rendered bar follows a resize from a 312-pixel gap to a 96-pixel
  gap (`48px` → `144px`). The existing 132/108/48-pixel expectations still pass.
- Targeted suites: 33 passed (`mobile-donate-viewport`,
  `monthly-supporter-progress`).
- Full suite: **5 failed, 672 passed, 677 total**, with the same five
  pre-existing failures recorded against the unmodified tree (campaign-page,
  campaign-story, donation-panel). No new failure appeared.

## Status

Committed as `a09a328`, not yet released: the push to `main` failed because the
GitHub credential on this machine belongs to an account with read-only access to
`doanluc-vku21/donation-website`. A real iPhone Safari retest is still needed:
browser emulation can verify the arithmetic, not the device's reported
`visualViewport` during toolbar transitions. To roll back, revert the two source
files; no data, payment or configuration change is involved.
