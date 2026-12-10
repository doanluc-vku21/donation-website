# Recent-donation payload cap — 2026-12-10

## Measurement

`https://donate.mealsupport.org/help-gaza` was loaded in headless Chromium
(iPhone user agent, 390×844), from a cloud container:

- The document was 272,697 bytes decoded and about 51 KB on the wire. 208,619
  bytes of it were the inline RSC payload.
- That payload contained 1,000 distinct recent-donation objects. Only 100 of
  them carried `chargedAmount`/`chargedCurrency`.
- TTFB was 115–125 ms on warm requests and 2.1–2.9 s on cold or uncached
  requests. FCP followed TTFB: 250–310 ms warm and 2.2–3.3 s cold.
- About 205 KB of first-party JavaScript was transferred.
- js.stripe.com and connect.facebook.net could not be reached from the
  measuring container, so third-party cost is not included in these numbers.

## Root cause

`lib/queries/campaigns.ts` has passed `donation_limit: 100` to
`get_recent_donations` since 2026-10-06. Production still returned about 1,000
rows. The deployed function does not apply that argument, so PostgREST's
default row ceiling decides the size. The charged-currency lookup is limited
to 100, which is why only the first 100 entries showed the amount actually
charged.

The 1,000 rows are serialized once (Flight dedupes the shared array). They are
still read from Supabase on every uncached render, hydrated on the client, and
re-keyed by the rotation provider.

## Change

- `RECENT_DONATION_LIMIT = 100` names the window that was already intended.
- The RPC request adds `.limit(RECENT_DONATION_LIMIT)`, so PostgREST returns
  at most 100 rows.
- The mapped list is trimmed to the same length as a second guard.
- The charged-currency lookup uses the same constant.

The contribution badge is unaffected because it uses the exact count from
`getCampaignContributionCount`. Stats, payments, webhooks and Meta are
unchanged.

**Visible effect:** the "see all" contributions modal now lists the 100 most
recent gifts instead of about 1,000. All 100 now show their charged currency.

## Expected size

Removing entries 101–1,000 from the captured production HTML gives 114,872
bytes instead of 272,697 (−58%). Gzip -9 gives 19,669 bytes instead of 53,014
(−63%). This is a calculation on the captured document, not a post-deploy
measurement.

## Validation

- New test: `tests/unit/campaign-recent-donations-limit.test.ts`. Its RPC mock
  ignores `donation_limit` the way production does. The test fails without the
  change and passes with it.
- `npm run typecheck` passes.
- `eslint --max-warnings 0` passes on the changed files.
- Full suite: 679 passed and 5 failed. The same 5 tests (`campaign-page`,
  `campaign-story`, `donation-panel`) also fail on a clean `HEAD`.

## Not changed

Cold TTFB of 2–3 s comes from `force-dynamic` rendering on a cold function plus
the Supabase round trips. Whole-page caching was ruled out earlier in
`docs/mobile-performance.md`. Function warmth is a Vercel deployment setting,
outside this change.
