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
buttons, the existing modal-open request, and the dialog's open state. It keeps
at most 80 lines in the page and sends no diagnostic data. Normal visits use the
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
