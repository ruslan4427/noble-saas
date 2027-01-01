# Spec 009 · Instagram → trial: first screen, funnel steps, shorter onboarding

Status: approved by Ruslan 2027-01-01 (points 1, 4, 5 of the IG funnel diagnosis). Class S. Branch `feat/009-ig-signup`.

## Why
Diagnosis 2027-01-01 (STATUS.md, screenshots/ig-funnel/): 1 165 reel views → 2 profile visits → ~1 real bio tap → 0 sign-ups.
The reels sell one idea (an empty chair from a no-show or late cancellation costs ~$40), the site's first screen
sells another ("online in 5 minutes"). After the tap there are ~10 screens to a trial, the owner's name is asked twice,
and we cannot see where people stop after opening /signup.

## 1. First screen (EN/ES)
- Hero speaks the reels' language with the reels' own figure: **$40 a cut** and **one no-show a week ≈ $1,920 a year**
  (noble-growth `content/2026-W53.slots.json`, thu-reel caption: $40 → $160 / 4 weeks → $1,920 / year). Example numbers, said as such.
- What the product really does against no-shows (checked in code): email reminder 2 h before every booking; SMS reminder
  when the client opted in to texts (Twilio is configured in prod, `sms_consent`); the client can cancel or reschedule from
  the link in the email (`/b/<token>`), so the slot goes back on the booking page.
- Brand stays **noblelink**; same design system and layout; no new lime fills (lime only as it already is on the dark hero).
- Email / SMS wording made the same on the landing and /pricing: "Email reminders, SMS when the client opts in".
- `<title>` / description follow the hero.

## 2. Funnel steps (same table `marketing_events`)
New event names, all sent from the browser through `POST /api/events` (allow-listed name + page, rate-limited, no PII):

| event | page | when |
|---|---|---|
| `signup_submit` | /signup | the form is sent |
| `signup_error` | /signup, /onboarding | any failed step; `detail` = error type from a fixed list (no text from the user) |
| `code_sent` | /signup | the 6-digit code was sent |
| `code_verified` | /signup | the code was accepted and the owner is signed in |
| `onboarding_step_1..3` | /onboarding | a step is shown |

Existing: `landing_view`, `signup_start` (opened /signup), `signup_finish` (account created, server), `trial_start`
(salon created, DB trigger) — `trial_start` **is** the "trial started" event; the name is kept so growth_reader keeps working.
Error types: `missing_fields`, `invalid_email`, `weak_password`, `rate_limited`, `server`, `network`, `code_send_failed`,
`code_invalid`, `code_expired`, `signin_failed`, `slug_taken`, `onboarding_failed`.

Migration `supabase/migrations/202701011200_funnel_steps.sql` (office applies, STEP 0 → 1 → 2): widens the name CHECK,
adds `detail text` (CHECK `^[a-z_0-9]{1,40}$`), adds view `marketing_funnel_steps` (counts per day × source × campaign).
Safe in any order: before it is applied, inserts of the new names fail inside `recordEvent`, are logged and ignored.
The growth_reader functions and `marketing_funnel` view are unchanged.

## 3. Onboarding: 3 steps, name asked once
1. **Your salon** — name + booking link + type (chips, default Barbershop).
2. **Hours** — opens/closes + timezone (default: the browser's if it is a US zone we list, else New York).
3. **Preview & launch** — terms line as today.
Owner name comes from sign-up (`user_metadata.full_name`); nothing else asks it. Hours are editable later in Settings;
type and timezone are not (checked in the dashboard), so they stay on screen but pre-filled, one tap to keep. Same insert into `organizations`, same onboarding_progress update.

## Not in scope
Google sign-in, removing the email code, the mobile business app's onboarding, deposit / no-show fee features.

## Done when
Tests + typecheck + CI green; screenshots before/after at 390 and 1280 in `screenshots/009/` (local, not in git);
PR open, not merged; SQL handed to the office.
