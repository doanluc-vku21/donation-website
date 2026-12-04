# Contribution count no longer stops at the recent-list cap — 2026-12-04

## Reported issue

The owner sent a screenshot of the contributions section on the production
campaign page. The badge beside the "Contributions" heading read
`1,000 Contributions` and the message "Maximum also can show 1000". The counter
had reached a round ceiling instead of the real number of confirmed gifts.

## Root cause

The badge total was taken from the recent-donation list when the page did not
pass an explicit total:

- `components/campaign/recent-donations.tsx` used
  `contributionCount ?? donations.length`.
- `lib/queries/campaigns.ts` fills that list from
  `get_recent_donations(campaign_uuid, donation_limit)`, a capped query; the
  deployed build requested 1,000 rows.

A capped list cannot report a total. The production RSC payload for
`/gaza-food` contained exactly 1,000 donation entries — the query ceiling — so
the badge printed the limit, and would have stayed at 1,000 for every further
gift. Only `/help-street-vendor` bypassed this by passing an exact count.

## Implementation

- `lib/queries/campaigns.ts` now reads an exact confirmed-payment count with
  `getCampaignContributionCount` in the same parallel batch as the campaign,
  options, stats and recent rows, and returns it as
  `Campaign.contributionCount`.
- A failed count resolves to `null` so the field is omitted and the page keeps
  its previous fallback instead of failing the whole campaign request. Recent
  donations, amounts, donor identity, payment status and webhook accounting are
  untouched.
- `components/campaign/campaign-page.tsx` resolves one total —
  `contributionCount ?? campaign.contributionCount` — and passes it to both
  recent-donations sections (mobile and desktop) and to the auto-refresh
  runtime. An explicit prop still wins.
- `app/help-mango-seller/page.tsx` and `app/help-mango-seller-1/page.tsx` add
  their seeded display gifts to the exact count, mirroring the existing
  street-vendor rule, so merging testimonials cannot lower the badge.
- `components/campaign/recent-donations.tsx` renders the section from an exact
  total even when the visible list is empty, but still hides it for a campaign
  that has never received a gift, so no page opens with an empty `0
  Contributions` block.
- `/help-street-vendor` is unchanged: it already passes
  `live confirmed payments + seeds` explicitly.

The count label keeps its meaning — confirmed payments, including repeat gifts —
not distinct people, and not the length of the visible list.

## Validation

- `npm run typecheck` passed.
- `npx eslint` with `--max-warnings 0` passed on every changed file.
- New coverage:
  `tests/unit/campaign-contribution-total-query.test.ts` (exact total is
  carried onto the campaign, zero stays zero, a failed count does not fail the
  page) and `tests/unit/campaign-contribution-total-badge.test.tsx` (badge
  prints 1,240 for a three-row list, an explicit total wins for seeded pages,
  and the list-length fallback survives) plus the empty-list and
  never-donated guards.
- Targeted suites: 77 passed across campaign-contributions-query,
  campaign-query-resilience, recent-donations, public-campaign-donations,
  mango-seller-campaign, monthly-campaign-pages and help-gaza-page.
- Full suite: **5 failed, 669 passed, 674 total**. The same full suite was then
  executed against the unmodified tree: **5 failed, 661 passed, 666 total**,
  with an identical failure list (campaign-page, campaign-story,
  donation-panel). The eight added cases all pass and no new failure appeared.
- `node_modules` was absent in this checkout, and `npm ci` refused the committed
  lock file (`Missing: typescript@5.9.3`). Dependencies were installed with
  `npm install --package-lock=false` for validation only; `package.json` and
  `package-lock.json` are unmodified.

## Deployment status and rollback

No build, commit, push or deployment was performed. To roll back, revert the
six changed files; no database migration, environment change or data repair is
involved. The only runtime cost is one extra HEAD count per campaign read, which
the existing 15-second campaign cache absorbs.
