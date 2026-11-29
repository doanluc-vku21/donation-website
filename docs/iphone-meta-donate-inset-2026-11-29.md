# iPhone Facebook and Messenger Donate inset

The supplied recording shows the campaign running in Messenger on iPhone.
The floating Donate bar stays close to the bottom while Messenger's controls
are collapsed and shifts when its controls return. The recording does not
show physical tap coordinates. The accompanying local trace contains scroll
events and no button input.

Reuse the existing 48 CSS pixel inset and visual viewport compensation for
iPhone Facebook and Messenger, which may omit Safari's browser tokens. Keep
the original Safari path and the layout for other browsers. The change also
adds the existing footer clearance when the inset applies. The Donate trigger,
payment flow, and signed diagnostic reporting behavior stay the same.

The authorized target is `darklife/donation-website`, Production from `main`.
The prior deployment `DEa4NhSC3E9GFynt3MxpjmA4hcBF` (source `870c90c`) is the
rollback target. Before release, a 390 × 844 browser test with the Messenger
user agent measured a 25 CSS pixel gap from the Donate button's lower edge to
the viewport bottom. Browser emulation can check layout and click delivery;
actual iPhone native gestures require a device retest.

Lint, TypeScript and an isolated production build passed. The full suite had
646 passing tests and seven failures matching the `870c90c` baseline. The new
cases cover app user agents, viewport changes and unaffected browsers.
