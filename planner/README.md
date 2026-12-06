# First $1,000 tracker

Static HTML, CSS and JavaScript. No build step and no new production dependency. The existing pinned Supabase browser SDK, project configuration, email-code/magic-link authentication, `trackers` table, and user IDs remain in use.

## Preview

From the repository root, run `npm run serve`, then open:

- `http://127.0.0.1:8765/planner/?preview=1` — opens the sample tracker directly; authentication is never initialized, and sample edits stay in memory.
- `http://127.0.0.1:8765/planner/` — the email signup/sign-in flow. The configured database is the existing service; use the sample preview for design review.

The preview is local, not a deployment. GitHub Pages is configured to publish `main`; this feature branch must not be merged until approved for release.

## Compatibility and saving

The existing `sb1k-data:<email>` local storage keys and `trackers.data` JSON shape are retained. The starting balance, monthly log rows (including custom labels and blank rows), completed steps, expenses, debt, buffer, investment assumptions and unknown extension fields survive normal edits and JSON exports. Debt/investment fields are retained in the export; the new interface focuses on saving the first $1,000.

New transactions use the existing `log[].add` amount: positive deposits and negative withdrawals. Optional `id`, `date`, `note` and `challenge` fields extend each row. `savingsPlan` holds the reason, contribution and cadence; `monthly` keeps the equivalent monthly contribution for compatibility. Math uses integer cents; old records are not rewritten on read. The older tracker does not understand withdrawals: do not roll back to the old writer after users begin recording them without adapting it first.

Changes save locally immediately, then serialize conditional writes against the existing `updated_at` timestamp. Failed writes show a retry notice and prevent accidental sign-out. Different remote versions require an explicit choice and provide an export of local changes. A failed initial read cannot create an empty replacement. No database migration or production user-data operation is part of this PR.

The service worker caches only named public app assets, never authentication or database requests. Fresh offline sign-in is unavailable. Email delivery and redirect allowlists remain controlled by the existing Supabase configuration.

## Tests

```sh
npm ci
npx playwright install chromium
npm test
npm run test:e2e
```

Unit coverage includes cents, validation, withdrawals, edits, deletion, legacy preservation, forecasts, month ends and CSV escaping. Playwright runs the flows on desktop and a mobile viewport using synthetic users and a mocked Supabase client. It covers email code success/failure, onboarding, history, plan changes, challenges, goal completion, downloads, reset/sign-out, reload persistence, failed saves, conflicting versions, null timestamps, direct preview isolation, keyboard focus, 320px layouts, reduced motion and axe WCAG A/AA checks.

Tests do not send real email or write production records. Actual inbox delivery, Supabase redirect configuration and deployed row-level security require a separate release smoke test using an authorized test account.
