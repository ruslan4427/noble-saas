# Spec 008 · Measurement + release feed for marketing (sync noble-saas ↔ noble-growth)

Status: **draft 2026-12-30, waiting for Ruslan's "yes"** (sync of the two projects approved by Ruslan via the Office;
this spec covers the noble-saas side). Class: **L** (ShipLoop): new data flow, a DB migration, a contract between
two projects. Nothing here is merged, deployed or run on the production database without a separate "yes".

## Problem
The product just shipped a large update (redesign, AI consultant, Our work, self-service cancel/reschedule, live
dashboard; client and business apps in beta). The SMM factory (`~/noble-growth`) promotes it on Instagram, but:
1. we cannot see which post / campaign brought a sign-up (PR #1 was never finished, 238 commits behind main);
2. the factory has no reliable source of what shipped and what may be claimed, so it either invents or waits;
3. brand colours/logo are copied by hand (the factory still risks the old gold look);
4. video/screens for posts are made ad hoc, with a risk of showing client data.

## A. Measurement

### A1. Sign-up attribution (rebuilt PR #1) — branch `feat/signup-attribution-rebased`
- Any page (root layout, `AttributionCapture`) stores `utm_source/medium/campaign/content/term` and `ref` from the
  URL in localStorage (last touch with UTM wins; direct visits do not overwrite). No cookies, nothing is sent
  until sign-up.
- `/signup` sends it to `POST /api/auth/signup`, which sanitizes it (known keys, ≤ 200 chars) and stores it in the
  auth user's `user_metadata.attribution` (also for a re-started unconfirmed sign-up).
- `supabase/migrations/202612301200_signup_attribution.sql`: table `org_signup_attribution` (org_id, signup_source,
  utm_*, ref, landing_path, captured_at), RLS on, no policies, revoked from anon/authenticated; an AFTER INSERT
  trigger on `organizations` copies the owner's metadata into it (web onboarding and the business app alike) and
  never blocks the insert; view `signups_by_source` (week × source × campaign → signups, paying),
  `security_invoker`, revoked from anon/authenticated.
- **Changed vs PR #1:** columns are NOT on `organizations` (that table is readable by anon for the booking page,
  so every salon's marketing source would be public), and onboarding code is untouched (the trigger does it).
- Before the SQL runs the code is harmless: metadata is stored, nothing reads it. Verified read-only 2026-12-30:
  `organizations.signup_source` and `org_signup_attribution` do not exist in production (old draft never applied).
- Report: `SELECT * FROM signups_by_source ORDER BY week DESC` in the SQL editor. Admin page: later, only if the
  SQL view is not enough (Noble has no admin area today; building one is a separate decision).

### A2. Site analytics without a cookie banner — options (Ruslan picks one)
| Option | What it gives | Cost / risk |
|---|---|---|
| **1. Vercel Web Analytics** (`@vercel/analytics`, `<Analytics/>` in the root layout) | page views, referrers, countries, devices; cookieless; custom events (`track('signup_start')`) | Custom events and UTM breakdowns depend on the Vercel plan — check the plan before relying on them; data stays in Vercel |
| **2. Own table `marketing_events`** (recommended as the funnel source) | events `landing_view`, `signup_start`, `signup_finish`, `trial_start` with utm_* and path; daily anonymous id (hash of IP+UA+day+salt, like rate limits), no cookies, no localStorage id | one public route `POST /api/events` (rate-limited, allow-listed names), one SQL file; we own the data and can join it to `org_signup_attribution` |
| 3. Both | 1 for traffic, 2 for the funnel | more moving parts |

Recommendation: **2** now (small, joins with A1, works on any plan), 1 optional later. Events: `landing_view`
(client, once per page load on `/`, `/pricing`, `/salon/*` is excluded), `signup_start` (form shown),
`signup_finish` (server, after `/api/auth/signup` 200), `trial_start` (server, organization created → trigger).
No client names/emails/phones in events. Code only after "yes" on the option.

## B. Release feed — THE CONTRACT
`releases/` in noble-saas, one file per release `releases/YYYY-MM-DD-<slug>.md`, YAML frontmatter:
`id, date, status (live|beta|soon), audience (owner|barber|client), title, one_liner (≤ 120, English),
facts[] (exact, checked, English), forbidden_claims[], screenshots[] (repo paths), demo_url, cta_url`
with `utm_source=instagram&utm_medium=social&utm_campaign=<id>`. Body: short description + where facts were checked.
- JSON Schema: `releases/schema.json` (generated from zod in `scripts/releases.mjs`).
- Validation: `npm run releases:check` in CI (`.github/workflows/ci.yml`), also checks id/date vs file name,
  UTM params, screenshot files exist. `--json` prints all cards for the factory.
- The factory reads the files from the local repo (`~/noble-saas/releases` on main) — no API, no network.
- Change control: fields change only with a "yes" from Ruslan and a matching change in noble-growth.
- First cards (this branch): live — redesign, ai-consultant, our-work, manage-booking, live-dashboard;
  beta — client-app, business-app. Facts checked in code and, where it matters, read-only in production.

## C. Brand tokens — one source
`scripts/brand-tokens.mjs` reads `src/app/globals.css` (all `--nb-*`: primitives, light, dark, resolved to hex;
radii) and `src/components/Logo.tsx` (logo geometry) and writes `brand/tokens.json` + `brand/logo/*.svg`
(mark, small mark, lockup, lockup + "Booking"; dark and light). CI fails if `brand/` is stale
(`npm run brand:check`). The factory reads `brand/tokens.json`; it never hard-codes colours.

## D. Real screens and video for the factory
`scripts/capture-marketing.mjs` (Playwright, not an app dependency): landing, pricing, demo salon page and booking
steps on phone (390) and desktop (1280), optional `--video`. Public pages and GET only: every non-GET request is
aborted, analytics are blocked, no sign-in, no uploads, so it creates no bookings. Tested on production
2026-12-30: 9/9 screenshots.
- **Finding:** the test salon chop-chop shows a real-looking phone and street address. The script masks `tel:`
  links and street-address text, but the clean fix is a **dedicated demo salon** (e.g. `noble-demo`) with a fake
  address/phone, demo barbers and services. Creating it writes to production → needs a "yes".
- Owner screens (live dashboard, Our work settings, AI settings) need a signed-in demo owner: same demo salon,
  a demo owner account, and a capture mode that signs in with credentials from env (never committed). Stage 2.
- Flow: capture to `releases/media/_capture/` (git-ignored) → pick frames → `releases/media/<id>/` → list them
  in the card's `screenshots[]`.

## Out of scope
Posting to Instagram (noble-growth), paid ads, an admin UI, changing SalonClient.

## Tasks
1. A1: review + merge `feat/signup-attribution-rebased` (replaces PR #1) → run the SQL (0 → 1 → 2) → end-to-end check.
2. A2: Ruslan picks option 1/2/3 → small PR.
3. B + C + D: review + merge `feat/008-marketing-sync`; tell noble-growth the paths.
4. Demo salon for capture (production data, "yes").
