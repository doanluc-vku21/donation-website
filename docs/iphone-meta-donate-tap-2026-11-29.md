# iPhone Facebook and Messenger Donate tap recovery

The supplied Messenger recording, IMG_9767.MP4, shows the floating Donate
button receiving pointer and touch start/end events about 66 ms apart. The
visible portion of the trace contains no click for that tap, and the form
does not appear in the recording. The gesture occurred while scroll events
were still arriving. The earlier bottom inset was already visible.

Only the floating Donate trigger in the iPhone Facebook and Messenger
in-app browsers gets tap recovery. A single primary touch must start and
finish within 300 ms, with movement no greater than 8 CSS pixels and the
release actually over the button. A pointer cancellation, another touch,
or loss of page visibility cancels recovery. The native click opens the
form immediately. If no click arrives within 375 ms of release, the
existing modal request opens the form. Matching late compatibility mouse
events are suppressed briefly so they cannot request the modal again or
dismiss it through the backdrop.

Lint, TypeScript, 52 targeted tests, and an isolated production build passed.
The full run had 657 passing tests and seven failures matching the
`f39c32f` baseline. The tests cover missing and normal clicks, drags,
touch cancellation, long presses, multi-touch, retargeted release,
late events, and keyboard activation. The in-app browser's actual touch
delivery still requires an iPhone retest.

The production target is `darklife/donation-website` from `main`.
The previous Ready deployment `5TD5Gb1jVabHiXxvf3GHQ2FyFK8a`
(source `f39c32f`) is the rollback target. To retest on a phone,
open the complete signed trace link in each app, start timing, scroll and
tap Donate once. If the tap fails, mark it in the trace panel before
retrying. The plain `#donate-debug` fragment provides only a local trace.
