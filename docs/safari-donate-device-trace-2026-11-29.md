# iPhone Safari Donate trace — 2026-11-29

The iPhone recording shows attempts immediately after swipes at about 5, 16.5,
and 21 seconds. A later tap opens the donation dialog. The recording alone
cannot show which DOM events Safari delivered. In particular, WebKit tests that
interrupting momentum scrolling need not dispatch a click:
[WebKit scroll interruption test](https://bugs.webkit.org/show_bug.cgi?id=231623).

Open [the Gaza campaign with the diagnostic enabled](https://donate.mealsupport.org/help-gaza#donate-debug)
in iPhone Safari. Expand **Donate trace** to check for `ready`, clear the trace,
and collapse the panel. Swipe down the page and tap the floating Donate button
while the content is still moving. If it fails, try once more after the page
settles. Close the donation form, expand **Donate trace**, and copy the text.
Repeat with a fully settled first tap for comparison. No payment is required.

The panel observes document scroll, touch and pointer events at donation
buttons, the existing modal-open request, and the dialog's open state. The
unqualified diagnostic link keeps at most 80 lines in the page. Normal visits use the
existing flow. Loading the diagnostic uses the same campaign and button
implementation as the recorded page.

- A first tap visible in the recording with no matching event suggests the
  gesture did not reach the observed page controls. The clipboard trace alone
  cannot show a physical tap the browser never dispatched.
- A touch followed by cancellation or no `click` points to gesture handling.
  `target=other` means the coordinates matched the button or the gesture
  began there, but the recorded event targeted a different element.
- A `click` without `modal:request`, or a request without `modal:opened`,
  identifies a different application path to investigate.
- `scroll:idle (200ms)` means no document scroll event arrived for 200 ms.
  It is a diagnostic timing marker, not Safari's native gesture state.

Validate and deploy through the existing `darklife/donation-website` production
pipeline on `main`. The previous production deployment is
`A9zNfkeNhmG2xGEGHnb4yqbD2o1i` (source `072704e`) and remains the rollback
target. Diagnostic verification does not establish the cause on the reported
iPhone. Capture that trace before changing gesture behavior.

Lint, TypeScript, and a production build with isolated configuration passed.
The full suite had 635 passing tests, including both trace tests. Its seven
failures match the `072704e` baseline.

## Automatic timing reports

On the authorized deployment, configure the server-only
`DONATE_TRACE_REPORT_SECRET` using 32 random bytes encoded as lowercase hex.
The receiver is disabled when this setting is absent. Issue a time-limited
invite to the tester as `/help-gaza#donate-debug=<expiry>.<signature>` where
`expiry` is a Unix timestamp in seconds and `signature` is the lowercase hex
HMAC-SHA256 of `donate-trace:v1:<expiry>` using the configured hex string as the
key. The invite only permits submitting diagnostic timing until expiry. The
signing key stays on the server. Keep the unqualified `#donate-debug` link for
local-only traces.

In iPhone Safari, open **Donate trace**, tap **Start test and send timing**, then
swipe and promptly tap the floating Donate button. The panel sends batches of
event timings under a random run ID to the same site's diagnostic receiver.
The upload does not include browser cookies, donor details, form values, or
payment information. The receiver records only the run ID and allowlisted
timing lines. Find them under `[donate-trace-report]` in Vercel Runtime Logs,
filtered to `POST /api/diagnostics/donate-trace`. Log availability depends on
the [Vercel retention window](https://vercel.com/docs/logs/runtime#limits).

If the first tap fails and the form stays closed, the tester can expand the
panel and tap **First tap didn’t open** before trying again. This adds a marker
to the same report. A physical tap for which Safari dispatches nothing is
otherwise invisible, so an empty event sequence by itself is inconclusive.
Compare `click`, `modal:request`, and `modal:opened` within the same attempt;
milliseconds are measured on the phone before upload. Remove the server key
and deploy the resulting configuration when the test is over.

Local validation passed lint, TypeScript, production build, and 11 focused
checks. A loopback HTTP test verified that the built receiver logs an authorized
timing snapshot, rejects an invalid key, and discards unrelated fields. The
signed-invite release passed lint, TypeScript, and a production build with
isolated configuration. Full suite: 638 passed, seven failures matching the
`2ef812e` baseline. The existing `2ef812e` production deployment
`DMysgsWEa3beiahaXVoEwiLL5oCV` serves as the rollback target for this release.
Only the Production environment uses the signing key. Invite values and
production verification records stay in the ignored local directory.

## Touch hit tests (2026-11-30)

After **Start test and send timing**, the signed test also logs input outside
Donate. Each `probe:` line includes the viewport-relative input point, the
event target category (`dom`), the category under the point (`hit`), and the
floating Donate button rectangle in left, top, width, height order. It includes
the page scroll position (`y`), time since the last document scroll event, and
the visual viewport in left, top, width, height order when available.
`scroll=active` means a scroll event was observed less than 200 ms earlier.
The diagnostic panel and open donation form are excluded from touch capture.
If a browser sends no input to the page, the tester’s missed-tap marker remains
the evidence of the attempt.

Lint, TypeScript, the isolated production build, and all 55 focused tests
passed. The full suite had 660 passes and the same seven failures as
`2f5ac4e`. The prior production deployment `2R5ktTHBBfpSZgJnrLah7daV7Xv4`
(source `2f5ac4e`) is the rollback target.
