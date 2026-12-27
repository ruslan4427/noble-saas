# Spec 006 · Plan

## Architecture
```
noble-saas (public repo)
├── src/                    Next.js web: unchanged, plus /api/client/* and /.well-known/*
├── shared/                 pure TS used by web and app: API types + zod schemas, time helpers (salonNow, toAmPm)
└── mobile/                 Expo app "Noble" (own package.json, EAS config; no secrets in git)
```
- **API.** The app never talks to Postgres directly. New routes under `/api/client/*` check the Supabase session
  (bearer JWT) and `app_metadata.role = 'client'`, then use the service role:
  - `GET /me`, `PATCH /me`, `DELETE /me` (account deletion: tokens, favorites, saved looks and files, the
    `auth.users` row; bookings stay with the salons, with `client_account_id` set to NULL).
  - `GET /bookings`: by verified phone, last 12 months, all salons.
  - `POST /bookings/:id/cancel`, `POST /bookings/:id/reschedule`: the spec 005 functions with an ownership check
    (verified phone = `booking.client_phone`) instead of a token.
  - `GET /salons/:slug`: public salon data, the same as the salon page today.
  - Booking goes through the existing `POST /api/bookings`, plus `client_account_id` when it is signed.
  - `POST /devices`, `DELETE /devices/:token`: push tokens.
  - `GET|POST|DELETE /favorites`, `GET|POST|DELETE /looks`.
- **Auth.** Supabase phone OTP with Twilio Verify as the provider (a Supabase setting that Ruslan makes). +1 numbers
  only. Rate limits through `rate_limit_hit`. After the first verify, the server creates `client_accounts` and sets
  `app_metadata.role`.
- **Notifications.** `src/lib/notify-client.ts` picks the channel for each client message:
  - push when an enabled device exists;
  - SMS when there is no device, or the push failed, or `notify_sms_too` is on (with consent);
  - email always, as today.
  Used by the booking confirmation, the reminders cron, and the spec 005 changes.
- **Deep links.** `src/app/.well-known/apple-app-site-association/route.ts` and `assetlinks.json/route.ts`. Values
  (team prefix, package, SHA-256) come from env vars, so nothing is hard-coded in the public repo. They return 404
  while unset.
- **App screens.**
  - Welcome / phone / code / name.
  - My bookings (upcoming, past).
  - Booking detail (cancel, reschedule).
  - Salon (services, barbers, book; native slot picker reusing `shared/` helpers and `/api/availability`).
  - Favorites; Looks; Settings (notifications, phone, delete account, privacy, terms).
- **Design.** Noble design system tokens (graphite and cool neutrals, lime only as the signal), Geist, 48 px touch
  targets. The salon accent applies on salon screens, as on the web.
- **Vercel.** Add `':(exclude)mobile'` to `ignoreCommand`.
- **CI.** Lint and type-check jobs for `mobile/` and `shared/`. EAS builds are manual.

## Stages and estimates (one agent, working days)
| Stage | What | Days |
|---|---|---|
| 0 | Ruslan: developer accounts, store names, Twilio for Supabase phone auth, the SQL | his time |
| 1a | `shared/`, `/api/client/*`, auth role guard, the SQL file, tests (route + ownership + 12-month limit + deletion) | 4–5 |
| 1b | Expo app skeleton: sign-in, my bookings, booking detail with cancel/reschedule, settings, delete account | 5–6 |
| 1c | Book again, salon screen and slot picker, favorites, push registration, `notify-client` + reminders cron, SMS fallback | 5–6 |
| 1d | Saved looks, universal/app links, "Get the app" on the web, privacy/terms texts, store listings, App Privacy and Data safety, TestFlight and internal testing | 4–5 |
| 1e | Store review fixes and release | 2–5 (review time) |
| **Total stage 1** | | **about 4–5 weeks** |
| 2 | Catalog (opt-in, city search) | about 2–3 weeks, later |
| 3 | Barber app | about 3–4 weeks, later |

## Gates ("yes" from Ruslan)
1. Spec approval, before any code.
2. Running the SQL.
3. Supabase phone-auth settings and Twilio (Ruslan does this himself).
4. Payment for the developer accounts.
5. Each store submission and release.
6. Merge of each PR, as usual.
