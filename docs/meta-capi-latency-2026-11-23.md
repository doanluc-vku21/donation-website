# CAPI latency investigation and optimization — 2026-11-23

## Scope and evidence

Read-only comparison of genuine paid Checkout events in MEAL SUPPORT INC's
Stripe account, production webhook logs for `darklife/donation-website`, and
Grow Mark → Donation Pixel 2 (`1116237120993773`). The production baseline is
`eac503effc1431759000d4b124e697e7f962774f`, deployment
`dpl_FvqrbB3Jb1tN28BL81mGV3DnJtTi`. The verified production project uses `main`
and includes `donate.mealsupport.org` and `foodhope.org` among its domains.

The original 1–2 hour delay is the organizer's report, not a measured duration
for the three payments below. Times are normalized to UTC. Stripe displays
EST (UTC−5), Vercel logs display Asia/Shanghai (UTC+8), and the selected Meta
reporting range uses Europe/London. Raw evidence and identifiers remain in
ignored, access-restricted `.local/meta-recheck-2026-11-23/`.

| Sample | Signed paid Checkout event (UTC, Nov 22) | Accepted-delivery marker (UTC, Nov 22) | Elapsed |
| --- | --- | --- | --- |
| A | 17:56:48 | 17:56:52.209 | 4.209 seconds |
| B | 18:22:51 | 18:22:55.046 | 4.046 seconds |
| C | 18:18:29 | 18:18:34.372 | 5.372 seconds |

All three `checkout.session.completed` snapshots have `payment_status=paid`;
their event creation times, rather than Session creation times, establish the
server-confirmed paid-event boundary. Stripe's corresponding Session update
requests returned 200 and recorded `meta_purchase_sent_at`. The code writes
this marker only after the Graph API returns success and `events_received=1`.
It is therefore an upper bound on API acceptance, not Meta's internal
reporting/attribution completion timestamp.

For A, the correlated Vercel request returned 200 in 3.98 seconds. Its trace
includes database/receipt work, a fresh Stripe Session read, a 77 ms POST to
the correct Graph `/events` endpoint, then the marker update. There was no
hourly queue in this observed website path.

Stripe's failed/pending delivery filter shows the newest failed attempts on
November 16, with the selected failure marked recovered. These historical
failures do not establish a current outage or the cause of today's reporting
delay. The actual destination list contains one active endpoint; the two
same-URL entries in Workbench's compact activity popover were not evidence of
two configured webhook destinations.

## Meta findings and limits

Meta's Purchase → Data Freshness panel for November 20–22 labels the average
website CAPI freshness **Hourly**, flags one issue, and says last updated
Today at 02:48 after a reload (previously 02:15). Preserve this warning as an unresolved aggregate observation;
do not call the dataset completely clean. The three recent direct website
deliveries above were accepted in seconds, so they do not explain that hourly
classification.

The selected dataset has direct CAPI and native Meta CAPI traffic. The
freshness panel does not expose a per-sender split or the individual receipt
timestamps needed to identify which source/events drive the hourly average.
Downloaded historical activity samples also have empty timestamp fields.
Neither the API marker nor the aggregate warning establishes exactly when a
particular event first appeared in Ads Manager. A delayed dashboard display,
post-acceptance processing/attribution, older delayed events, or another
integration cannot be distinguished with the available per-event UI data.
No unsupported sender was disabled and no event timestamps were rewritten.

Meta's [official CAPI guide](https://developers.facebook.com/documentation/ads-commerce/conversions-api/using-the-api)
distinguishes event transaction time from upload time and describes verifying
events in Events Manager separately. API acceptance must not be represented
as completed ad attribution or an instant reporting guarantee.

## Scoped optimization

Previously accounting and receipt processing completed before CAPI started.
The webhook now runs these two independent paths concurrently, awaits both,
and returns 500 if either fails. A database/receipt failure can no longer
prevent that attempt from reaching CAPI. A Meta failure cannot cancel pending
accounting. Successful CAPI acceptance retains the fresh Session marker;
accounting retries skip accepted delivery, while ambiguous marker failures
reuse the same `purchase_<Session ID>` for deduplication.

New acceptance logs record transaction time, API acknowledgment time, total
delivery lag and HTTP-request duration with a hashed reference. No raw
Checkout ID, donor information, payload, credential or free-form response is
included. Unpaid/sandbox gating, actual amount/currency, primary dataset,
signed webhook verification and recurring-invoice behavior are unchanged.

This reduces avoidable website waiting and retry coupling. It does not fix or
claim to eliminate Meta's aggregate hourly warning or the organizer's
unmeasured 1–2 hour Ads Manager display delay.

## Validation and release

Validated with Node 24.15.0 and the repository's npm 12.2.1:

- ESLint with zero warnings and TypeScript checking passed.
- Four targeted Meta/payment webhook test files passed, **38 tests**.
- Full suite: **597 passed, 7 failed** across 62 files. All seven failures
  were reproduced from a fresh archive of untouched `eac503e`: campaign-page
  lacks the App Router test context (two); campaign-story expects content no
  longer rendered (two); donation-panel expects older UI labels/behavior
  (three). These unrelated failures were not suppressed or edited.
- The final Next.js production build passed with isolated placeholder
  configuration and CAPI disabled. This checks compilation/prerendering, not
  real payment behavior or production-service credentials.
- Regression coverage includes slow/failing accounting, early CAPI failure,
  waiting for both paths before replying, marker-write retry, asynchronous
  paid confirmation, both failure causes, stable payment timestamps, and
  acceptance-log redaction. Existing payment/Meta tests remain enabled.

Production delivery uses the confirmed project's automatic `main` deployment.
Read back the deployed revision/Ready status and domain assignment after push;
retain release screenshots/log observations under the private evidence
directory. A newly accepted genuine payment is needed to measure the optimized
production path; mocked tests and deployment readiness do not establish its
real latency or eliminate Meta's freshness warning.

No real payment, historical webhook replay or diagnostic donor email was
initiated. No credential, tracking enablement or Meta rule was changed.

Rollback: revert the scoped webhook/sender commit and redeploy the prior
production revision. There is no schema or environment migration; existing
acceptance markers and stable Purchase event IDs remain valid.
