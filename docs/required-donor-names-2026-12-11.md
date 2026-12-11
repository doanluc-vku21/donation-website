# Required donor names on every donation page — 2026-12-11

Meal Support asked for first and last names to be required again on every
donation page, replacing the optional names introduced on 2026-11-02 for
`/akram-shake-1` (monthly) and the standard upsell pages (`/help-gaza`,
`/akram-shake-2`, `/help-mango-seller`, `/help-mango-seller-1`,
`/help-street-vendor`).

`areDonorNamesOptional()` in `lib/donation-page-policy.ts` now returns `false`,
so the donor form marks both names as required, drops the "Optional"
placeholders and hint, and Hosted Checkout rejects a request without both names
("Please enter your name and email."). Email remains required and validated.
The separate child-health monthly optional-information behaviour is unchanged.

Tests that asserted optional names now assert the required behaviour. They were
edited without a local `node_modules`, so lint, type checking and the unit tests
must be run in CI or locally before relying on them.
