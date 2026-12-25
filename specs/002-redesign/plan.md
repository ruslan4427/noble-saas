# Spec 002 plan: six PRs

Order matters: 1 → 2 → 3 → 4 → 5 → 6. Each PR is a branch from `main`, a Vercel preview,
Ruslan's review, "yes", merge, smoke on prod. Estimates are agent working days, including
screenshots and checks. Line counts are today's file sizes (2026-12-25).

Before stage 3: merge the pending branches that touch the same files
(`feat/rate-limit`, `chore/review-leftovers`, `feat/signup-attribution`).

## PR 1 · Foundation: tokens, Geist, tabular numbers (≈ 1 day, S/M)
Visible change: the body font becomes Geist (it is Arial today); nothing else on purpose.
- `src/app/globals.css`: primitives and semantic tokens from the artifact `tokens.json`
  in `@theme`; light and dark sets under `[data-theme="light"]` / `[data-theme="dark"]`;
  radii 8/10/12/16/pill, `border-hairline`, shadows only `shadow-md`/`shadow-lg` for
  overlays; `--font-sans`/`--font-display` = Geist, `--font-mono` = Geist Mono;
  `.tabular` → `font-variant-numeric: tabular-nums`; one `prefers-reduced-motion` rule.
  Keep `--color-noble-*` as aliases pointing at their current values for one release.
  Remove the `prefers-color-scheme: dark` `:root` block and `font-family: Arial` on `body`.
- `src/app/layout.tsx`: `data-theme` default `light` on `<html>`; landing/pricing set
  `dark` on their own root (stage 3).
- `docs/DESIGN_SYSTEM.md` and the "Design System" part of `CLAUDE.md`: replaced by a
  short pointer to the artifact and the token names (old cream/gold rules removed).
- Update the hex → token map (artifact `migration.md` has a few stale dark values from an
  earlier palette, e.g. `#a8977f`, `#c9b9a3`, `brown-850`): fix them in the artifact
  before PR 3.
- Tests: none new; build + typecheck + lint + existing vitest.

## PR 2 · Logo and brand assets (≈ 0.5–1 day, S)
- `src/components/Logo.tsx`: inline SVG lockup and mark (from the artifact's
  `noble-lockup-*`, `noble-mark-*`, `noble-mark-small-*`); props `variant`
  (`lockup` | `mark` | `small`), `booking` (descriptor), colours by `currentColor` +
  `--logo-slot`.
- `src/app/icon.svg` (= `noble-favicon.svg`, follows browser colour scheme),
  `src/app/favicon.ico` (16/32 from the small mark), `src/app/apple-icon.png` (180, from
  `noble-app-icon.svg`), `src/app/manifest.ts` (name, icons 192/512, `theme_color`
  `#0b0d10`), `src/app/opengraph-image.png` (1200×630, dark, lockup + promise line).
  Salon pages keep their own OG text; image stays Noble's until stage 6.
- Replace the typeset "Noble" in headers/footers: `HomeClient.tsx`, `pricing/page.tsx`,
  `login`, `signup`, `forgot-password`, `reset-password`, `verify-email`, `onboarding`,
  `dashboard`, `analytics`, `billing`, `legal/**`, `sms-consent`, `demo-booking`.
  "Powered by Noble" on the salon page stays text.
- `public/noble-instagram-avatar.svg` (old gold scissors): replace with
  `noble-avatar.svg`; the Instagram profile picture itself is Ruslan's manual step.
- Checks: favicon at 16/32 in Chrome light/dark tab, iOS home screen icon on a phone,
  OG preview (opengraph.xyz or Telegram/iMessage paste).

## PR 3 · Landing, pricing, marketing pages (≈ 2 days, M)
Dark: `src/app/page.tsx` → `HomeClient.tsx` (295 lines), `pricing/page.tsx` (113),
`LangToggle.tsx` (15). Light: `demo-booking/page.tsx` (194), `legal/page.tsx` (28),
`legal/privacy` (132), `legal/terms` (182), `sms-consent/page.tsx` (209).
`promo/**` are 5-line redirects (no change).
- Artifact cards: TopNav (dark), LandingHero, ScreenLandingHero, PricingCard, Card,
  Button, Footer (full).
- `#C9A84C` fills → `accent`; gold text → `accent-ink`; glows removed; `rounded-2xl` →
  `radius-lg`/`radius-md`; brown → `surface-inverse` / `ink`.
- The hero phone mock shows a salon card in a salon colour (proves the two layers).

## PR 4 · Auth and onboarding, light theme (≈ 1.5 days, M)
`login` (115), `signup` (267), `forgot-password` (90), `reset-password` (154),
`verify-email` (125), `onboarding/page.tsx` (273).
- Cards: Field, Input, PhoneInput, Select, Checkbox, Button, Alert, BookingStepper (for
  the 6 onboarding steps).
- Error and success colours → `danger`/`success` with icons; focus ring on every field.
- Onboarding "preview" step will show the salon accent once stage 6 lands (placeholder
  until then).

## PR 5 · Dashboard, analytics, billing, light theme (≈ 3.5 days, L)
`dashboard/page.tsx` (811), `analytics/page.tsx` (114), `billing/page.tsx` (200),
components `BookingCalendar` (429), `CalendarBlocks` (404), `CapacityWidget` (231),
`FeedbackButton` (143), `RecentBookings` (281), `StaffSchedule` (341), `TimePicker` (96),
`TrialBanner` (47). About 3,100 lines; split into two commits (shell + lists / calendar +
schedule) if review gets heavy.
- Cards: Sidebar, MobileTabBar, TopNav (light), ScreenDashboardBookings, StatTile,
  DataTable, ListRow, StatusChip, Tabs, SegmentedControl, Modal, BottomSheet, Toast,
  EmptyState, Skeleton, Banner (trial), Pagination.
- Staff colours → `staff-1…6`; status → `success`/`warning`/`danger`/`info`/cancelled
  struck through.
- Owner notice (decision 2): one-time dismissible "New look" banner (localStorage).
  No Light/Dark switch, no email.

## PR 6 · Salon page with the barber's colour (≈ 3 days, L)
Default (decision 1): `brand_color` empty → the Noble system style (graphite accent, white
text), the same for every salon; gold only if a barber picks it.
Code: `salon/[slug]/page.tsx` (select list + accent), `salon/[slug]/SalonClient.tsx`
(1171 lines; classes and markup only, frozen functions untouched), `[slug]/page.tsx`
(24, redirect), new `src/lib/salon-accent.ts` + `salon-accent.test.ts`,
dashboard settings: accent picker with live contrast preview, logo and cover upload.
Data: `specs/002-redesign/sql/organizations_brand.sql` → copied to
`supabase/migrations/YYYYMMDDHHMM_organizations_brand.sql` in this PR; Ruslan runs
STEP 0 → STEP 1 → STEP 2 **before** the merge: the new select names the new columns and
would fail without them. The columns are nullable, so the old code keeps working after the
SQL and before the merge.
- Cards: ScreenSalonMobile, ServiceCard, MasterCard, DayStrip, TimeSlotGrid,
  BookingStepper, PhoneInput, Footer (compact, "Powered by Noble").
- `slot-booked` rule in `globals.css` (WebView `!important` overrides) keeps its purpose
  with new colours (`surface-muted`, `ink-muted`, strike-through).
- Salon OG image: optional `opengraph-image.tsx` per salon (name + accent) — only if cheap.
- CI: a `grep` check that fails on new hex colours in `src/app` and `src/components`
  (Lexora/FieldMark excluded).

## Total
≈ 11–12 agent days across six PRs; Ruslan's time: review six previews, run one SQL,
swap the Instagram avatar.
