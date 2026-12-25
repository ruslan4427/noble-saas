@AGENTS.md

# Noble SaaS — Project Brief for Claude

Multi-tenant barbershop booking SaaS. Salon owners get a dashboard + a public booking page at `/salon/[slug]`.

---

## Stack

- **Next.js 16.2.3** — App Router, async `params: Promise<{slug}>`, no `getServerSideProps`
- **React 19**, **TypeScript 5**, **Tailwind CSS v4** (no `tailwind.config.js`, uses `@theme` in CSS)
- **Supabase** (`@supabase/supabase-js` ^2.102, `@supabase/ssr` ^0.10)
- **Stripe** ^22 — subscriptions (starter $19 / pro $39 / business $79)
- **Resend** ^6 — transactional email
- **Twilio** REST API via `fetch` (`src/lib/sms.ts`, no SDK) — SMS
- **Sentry** — error tracking via `src/lib/logger.ts`
- **Fonts**: Geist Sans + Geist Mono via `next/font/google`

---

## Two Supabase Clients — Never Mix Them

**Browser client** — `src/lib/supabase.ts` — use in `'use client'` components only:
```ts
import { createClient } from '@/lib/supabase'
const supabase = createClient() // uses NEXT_PUBLIC_SUPABASE_ANON_KEY, subject to RLS
```

**Server/Admin client** — `src/lib/supabase-server.ts` — use in API routes and server components only:
```ts
import { supabaseAdmin } from '@/lib/supabase-server' // uses SUPABASE_SERVICE_ROLE_KEY, bypasses RLS
```

Never import `supabaseAdmin` in client components. Never import browser `createClient` in API routes for privileged operations.

---

## Key Files

| File | Role |
|---|---|
| `src/app/salon/[slug]/page.tsx` | **Server component.** Fetches org + staff + services via service role, **explicit public columns only** (never `select('*')`: everything here is serialized to the browser). No UI here. |
| `src/app/salon/[slug]/SalonClient.tsx` | **`'use client'`.** All booking state, slot logic, and UI (~650 lines). |
| `src/app/dashboard/page.tsx` | Owner dashboard: manage staff, services, schedule, calendar blocks |
| `src/app/onboarding/page.tsx` | 6-step post-signup wizard (name → category → timezone → profile → hours → preview) |
| `src/app/billing/page.tsx` | Stripe subscription management |
| `src/lib/slots.ts` | Exported slot utilities: `toMinutes`, `toTimeStr`, `toDateStr`, `buildSlots`, `isSlotBlocked`, `localToUtcMs` |
| `src/lib/booking-validation.ts` | Server-side booking integrity (vacation / day-off / hours / break / block / overlap) |
| `src/lib/email.ts` | Resend email helpers (booking confirmation, reminder, trial ending, payment success) |
| `src/lib/sms.ts` | Twilio SMS helpers |
| `src/lib/logger.ts` | Structured logger + Sentry breadcrumbs (log ids, never client names/phones/emails) |
| `src/lib/auth.ts` | `getSessionUser`, `requireOrgOwner`, `requireBookingOwner`: every owner API route starts with one of these |
| `src/lib/booking/` | Server booking: request schema + salon-timezone times (`request.ts`), notifications (`notify.ts`) |
| `src/lib/rate-limit.ts` | Postgres fixed-window limits (`rate_limit_hit` RPC); fails open if the RPC is missing |
| `src/lib/stripe.ts` | Lazy Stripe client pinned to API `2026-03-25.dahlia` + field helpers |
| `src/constants.ts` | `DEFAULT_WORK_START`, `DEFAULT_WORK_END`, `APP_URL` |
| `src/types.ts` | Shared `DaySchedule` interface |

---

## Stable Logic — DO NOT MODIFY

These functions in `SalonClient.tsx` are frozen since commit `6b29244`. They have named bug fixes (BUG-05, BUG-08, BUG-12, BUG-13, BUG-15). Do not refactor or move without explicit instruction:

- `toDateStr(d)` — uses local date parts (not UTC) to match browser calendar
- `toMinutes(time)` / `toTimeStr(minutes)` — 24h only, never pass AM/PM strings
- `isSlotBlocked(dateStr, slotMin, slotEndMin, staffId, blocks)` — uses UTC parts from block timestamps (BUG-05)
- `buildSlots(date, schedule, bookedSlots, duration, blocks, staffId)` — includes break validation (BUG-08) and past-time cutoff
- `isValidPhone(p)` — strip non-digits, check length ≥ 7
- `DATES_14` — computed **outside** the component, never inside (BUG-12)

**Internal format is always 24h.** Only convert to AM/PM at the display layer via `toAmPm()` from `src/lib/time.ts`.

---

## Booking Flow

**Steps:** `hero → service → staff → time → confirm → done`

- 1 staff member → staff step is skipped (auto-selected in `handleSelectService`)
- `handleBookCTA()` always goes to `'service'` first
- Booking is created by **`POST /api/bookings`** (spec `specs/001-server-booking.md`): the server
  takes price/duration from `services`, converts the salon-local time with `org.timezone`,
  runs `validateBookingSlot`, inserts with the service role. The browser never writes `bookings`.
- 409 from the route → "slot taken" flow (refresh `booked_slots`, back to time step)

**Slot cache model:** `bookedSlotsMap: Record<"staffId_YYYY-MM-DD", string[] | null>`
- `undefined` key = never fetched → triggers `useEffect`
- `null` = fetch in-flight
- `string[]` = loaded
- Always **delete** the key on date select to force fresh fetch (never cache stale slots)
- Always **append** newly booked slot to cache after successful insert

---

## Design System

**Migrating to the Noble design system (spec 002, `specs/002-redesign/`).** Tokens are in
`src/app/globals.css` (`--nb-*` + `@theme` utilities); details in `docs/DESIGN_SYSTEM.md`.
New or touched UI uses tokens (`bg-surface`, `text-ink-muted`, `border-border`,
`bg-accent text-on-accent`, `text-accent-ink`, `rounded-card` …), never raw hex.
Geist everywhere, tabular digits, light theme by default (`data-theme`), dark on landing/pricing.
Old hex → token map: `specs/002-redesign/hex-map.md`.

**Legacy palette (still in most components until their stage):**

**Colors:**
- Background: `#f5f0e8` (cream)
- Header / footer: `#1a1208` (dark brown)
- Accent / CTA: `#C9A84C` (gold), hover `#e8d08a`
- Cards: `bg-white rounded-2xl shadow-sm border border-[#e8dfc9]`
- Text primary: `#1a1208` · secondary: `#6b5744` · muted: `#9c8b7a`

**Rules:**
- Touch targets: `min-h-[44px]` minimum everywhere
- Inputs: `min-h-[48px]` or `min-h-[52px]`, `rounded-2xl`
- Primary CTA: `rounded-2xl shadow-lg shadow-[#C9A84C]/20 active:scale-[0.97]`
- All time displays in UI: `toAmPm(time)` — never raw 24h strings
- Footer always renders (no `return null` guard) — dark bg, Instagram + TikTok + Telegram SVG icons

**Landing page** (`/`) uses dark theme `bg-[#0F0A00]` — different from booking page cream.

---

## API Routes

Owner routes require a session (`requireOrgOwner` / `requireBookingOwner` in `src/lib/auth.ts`).
Public routes take ids only and read everything else from the database.

| Route | Who | Purpose |
|---|---|---|
| `POST /api/bookings` | public, rate-limited | Create a booking (spec 001) + notifications |
| `GET /api/availability` | public | Free slots for a master/day |
| `POST /api/reschedule` | owner | Move a booking |
| `POST /api/booking/status` | owner | Change booking status |
| `POST /api/email/reschedule` | owner | Reschedule emails |
| `POST /api/sms/send` | owner | SMS about a booking (needs consent) |
| `POST /api/sms/optout` | Twilio (signed) | STOP/START keywords |
| `POST /api/staff` | owner | Add staff (plan limit) |
| `GET /api/analytics/capacity` | owner | Utilization |
| `POST /api/feedback` | signed in | Feedback to Google Sheet |
| `POST /api/auth/*` | public, rate-limited | Signup, OTP, password reset |
| `POST /api/stripe/checkout`, `/cancel` | owner | Billing |
| `POST /api/webhooks/stripe` | Stripe (signed) | Subscription sync, idempotent via `billing_events` |
| `GET /api/cron/reminders` | `Bearer CRON_SECRET` | Reminders; called every 15 min by `.github/workflows/cron.yml` |

---|---|
| `POST /api/book` | Server-validated booking insert |
| `POST /api/reschedule` | Reschedule existing booking |
| `GET /api/booking/status` | Booking status by ID |
| `POST /api/email/booking` | Send booking confirmation email |
| `POST /api/email/reschedule` | Send reschedule email |
| `POST /api/sms/consent` | Record SMS opt-in |
| `POST /api/sms/send` | Send SMS via Twilio |
| `GET /api/cron/reminders` | Cron: send 2h-before reminders (auth: `Bearer CRON_SECRET`) |
| `POST /api/stripe/checkout` | Create Stripe checkout session |
| `POST /api/webhooks/stripe` | Handle Stripe events (idempotent via `billing_events` table) |
| `GET /api/analytics/capacity` | Staff capacity utilization |

---

## Database Tables (Supabase)

| Table | Purpose |
|---|---|
| `organizations` | Org profile: name, slug, timezone, plan_id, sub_status, trial_ends_at, social links, phone, address |
| `staff` | Staff members (name, role, avatar_url, is_active) |
| `services` | Service catalog (name, price_cents, duration_min, is_active) |
| `staff_schedule` | Weekly schedule per staff (work_start/end, break_start/end, is_day_off, day_of_week 0=Sun) |
| `vacation_blocks` | Date ranges when staff is unavailable |
| `bookings` | Bookings: start_time, end_time, duration_min, status (confirmed/pending/cancelled) |
| `calendar_blocks` | Admin-defined blocks (staff_id null = all staff); stored as UTC timestamptz |
| `billing_events` | Stripe webhook deduplication log |
| `sms_consent` | SMS opt-in records |

**Booking overlap protection:** `EXCLUDE USING GIST (master_id WITH =, tstzrange(start_time, end_time, '[)') WITH &&) WHERE status IN ('confirmed', 'pending')` — error code `23P01`.

---

## Database Changes

See `supabase/README.md`. SQL is run by hand in the Supabase SQL Editor, always STEP 0 (read-only)
→ STEP 1 (one transaction) → STEP 2 (verify), with a ROLLBACK block. New files are named
`supabase/migrations/YYYYMMDDHHMM_name.sql`. `supabase/schema-snapshot.md` lists production columns.
Never REVOKE table SELECT from anon on organizations/staff: `{public}` policies on other tables
read them in subqueries (see `public_read_pii.sql`).

---

## Environment Variables

```env
# Public
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=

# Server only
SUPABASE_SERVICE_ROLE_KEY=
RESEND_API_KEY=
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_PHONE_NUMBER=            # or TWILIO_MESSAGING_SERVICE_SID (preferred)
TWILIO_MESSAGING_SERVICE_SID=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
STRIPE_STARTER_PRICE_ID=
STRIPE_PRO_PRICE_ID=
STRIPE_BUSINESS_PRICE_ID=
APP_URL=https://www.noblelink.app
CRON_SECRET=                    # also a GitHub Actions secret (cron.yml)
BILLING_EXEMPT_EMAILS=          # comma list, skip paywall (support/testing)
RATE_LIMIT_SALT=                # optional, salts rate-limit key hashes
NEXT_PUBLIC_SENTRY_DSN=
GOOGLE_SERVICE_ACCOUNT_EMAIL=   # feedback sheet
GOOGLE_PRIVATE_KEY=
```

---

## Commands

```bash
npm run dev    # local dev
npm run build  # production build (run before every deploy to catch errors)
npm run lint   # ESLint
npm run typecheck
npm test       # vitest (src/**/*.test.ts)
```

CI (`.github/workflows/ci.yml`) runs typecheck, lint, tests and a build without secrets on every PR.

Deploy: push to `main` → Vercel auto-deploys.

---

## Extended Docs

Detailed technical references in `docs/`:
- `docs/STABLE_LOGIC.md` — slot algorithm deep-dive, bug fix history
- `docs/DESIGN_SYSTEM.md` — full color/spacing/component patterns
- `docs/STRUCTURE.md` — complete file map
- `docs/TECH_STACK.md` — versions and integration details
- `docs/CONTEXT_MAP.md` — session quick-start reference
