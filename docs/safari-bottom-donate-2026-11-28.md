# Safari bottom Donate follow-up — 2026-11-28

The owner still reports repeated taps on the bottom Donate button after the
activation fixes. This change addresses positioning and viewport risks. The
owner's exact iPhone failure has not been reproduced on a native device.

## Evidence and limits

- The current production mobile layout at 390 × 844 places the button's lower
  edge 25 CSS pixels above the viewport bottom. Its fixed bar is nested under
  the campaign main element, whose computed overflow is `hidden auto`.
- Safari has a documented behavior in which bottom-edge taps reveal browser
  chrome rather than reach webpage controls. The older WebKit report describes
  a 44-pixel area; it supports a mechanism, not proof for the owner's iOS version.
- Safari viewport bugs can leave fixed controls below the visible viewport
  during browser-toolbar changes. Current-device logs are still needed to
  establish which mechanism caused the owner's individual failed taps.

References: [bottom-edge taps](https://bugs.webkit.org/show_bug.cgi?id=194235),
[Safari viewport sizing](https://bugs.webkit.org/show_bug.cgi?id=281063).

## Change

Render the fixed bar in a body portal so campaign overflow/containing blocks do
not clip it. In iOS Safari, add 48 pixels above the bottom edge and compensate
for the portion of the layout viewport covered below the visual viewport.
Follow viewport resize/scroll changes without replacing the bar. Ignore pinch
zoom when calculating toolbar occlusion. Retain safe-area padding, Arabic
content direction, keyboard activation, early click capture, and the existing
visibility rule. Add footer clearance for the raised bar. Other browsers keep
their existing bottom offset.

No early touch activation, prevented scrolling, payment confirmation, tracking,
subscription, database or credential changes are included.

## Validation and release

- Regression coverage includes iPhone/iPad detection, other browsers, toolbar
  expansion/collapse, viewport offsets, invalid readings, pinch zoom, portal
  placement and cleanup. Existing public-donation tests query the document base
  so their original checks include the portaled sticky bar.
- ESLint with zero warnings, TypeScript and production build passed. Build uses
  isolated placeholders; it is not production payment verification.
- Full suite: 633 passed, seven failed. The seven failure names exactly match
  the recorded `ed332ac` baseline; no full-suite pass is claimed.
- Authorized target: `darklife/donation-website`, `main`, Production and existing
  domain aliases. Prior source: `ed332ac`; rollback deployment:
  `GcU7m5p3V8mFWtPVhMBBhJq3rW4k`.
- No real charges or donor emails are used. Live checks and complete test results
  are retained privately in `.local/safari-bottom-donate-2026-11-28/`.
- Mobile viewport and Safari user-agent emulation exercise layout/activation;
  they do not establish behavior in the actual iPhone Safari browser chrome.
