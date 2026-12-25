# Spec 002: interface redesign on the Noble design system

Status: draft 2026-12-25, waiting for Ruslan's "yes" · Class: L (ShipLoop)
Source of truth: the design-system artifact **"Noble Booking design system"**
(b71a3a23…, https://claude.ai/artifact/PcPxDKHVwdS7KkG6Xkvhw3): brand platform, tokens,
components, migration map, official logo 1d ("a link over a held slot").
The second artifact "Noble brand system" is an archive and is not a source.

## Problem
The UI is built on the old "barbershop premium" look: cream `#f5f0e8`, brown `#1a1208`,
gold `#C9A84C` (gold text on cream is 2.0:1), warm grey muted text (2.9:1), `rounded-2xl`
and gold glows everywhere. It is hard-coded: 39 distinct 6-digit hex values, about 600 hex uses in
`src/**/*.tsx`. The approved brand says the opposite: Noble is software behind the
scenes, reliable and precise, not "luxury". The salon page shows Noble's gold instead of the
barber's own brand. Small technical debts sit in the same place: `body` uses Arial
(globals.css) although Geist is loaded; a `prefers-color-scheme: dark` block flips the
`--background` of pages that were never designed for it; no motion is reduced; there is no
favicon, app icon, manifest or OG image of our own.

## Goal
One visual system in code, equal to the artifact:
- **Noble brand layer** (landing, pricing, login/signup, onboarding, dashboard, billing,
  analytics): graphite base, signal lime `#c8f04a` on dark, olive `#4b6200` for text and
  accents on light, Geist everywhere, tabular numbers, soft radii 8/10/12/16/pill, hairline
  borders instead of shadows, restrained motion, the official logo.
- **Salon layer** (`/salon/[slug]`): neutral light base and the barber's accent colour
  (`brand_color`), with the text colour on the accent chosen automatically (≥ 4.5:1).
  Noble appears only as "Powered by Noble".

## Out of scope
- Booking logic and the frozen functions in `SalonClient.tsx` (CLAUDE.md "Stable Logic":
  `toDateStr`, `toMinutes`/`toTimeStr`, `isSlotBlocked`, `buildSlots`, `isValidPhone`,
  `DATES_14`). Only markup and classes around them change.
- Copy and features (except the new salon accent setting and logo/cover fields).
- Transactional email templates (`src/lib/email.ts`, still gold): a follow-up spec.
- Lexora and FieldMark pages served from this app (`src/app/lexora/**`, `src/app/fieldmark/**`).
- Instagram content factory (noble-growth, still gold templates): a separate decision for
  Ruslan with exact changes; nothing here touches it.

## What changes, by surface
| Surface | Routes / files | Theme | Change |
|---|---|---|---|
| Foundation | `src/app/globals.css`, `src/app/layout.tsx` | both | Tokens in `@theme` (semantic, per `[data-theme]`), Geist on `body`, `tabular-nums` for times/prices/stats, reduced motion, old `--color-noble-*` kept as aliases for one release |
| Brand assets | `src/app/icon.svg`, `favicon.ico`, `apple-icon.png`, `manifest.ts`, `opengraph-image.png`, `src/components/Logo.tsx` | — | Logo 1d everywhere the typeset "Noble" is today; icons and OG of our own |
| Landing, pricing, marketing | `/`, `/pricing`, `/demo-booking`, `/legal/**`, `/sms-consent` | dark (landing, pricing), light (legal, sms-consent) | Lime on graphite, new hero, cards with hairlines, no gold |
| Auth and onboarding | `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email`, `/onboarding` | light | Was dark brown; graphite buttons, olive links, focus ring |
| Dashboard | `/dashboard`, `/analytics`, `/billing` + `src/components/*` | light | Sidebar/top bar with logo, Card/DataTable/StatTile/StatusChip from the system, staff colours `staff-1…6`, status colours by lightness |
| Salon page | `/salon/[slug]`, `/[slug]` | light + salon accent | Neutral base; `--salon-*` from `brand_color`; salon name/logo/cover header; "Powered by Noble" |

## Two layers in code
- Theme is a `data-theme="dark" | "light"` attribute on the route's root element (not
  `prefers-color-scheme`). Landing and pricing are dark; everything else is light.
- Salon page root gets `class="nb-salon"` and inline CSS variables
  `--salon-accent`, `--salon-on-accent`, `--salon-accent-ink`, `--salon-accent-soft`,
  computed **on the server** in `salon/[slug]/page.tsx` by `src/lib/salon-accent.ts`
  (the rule from the artifact README → "Salon accent": on-accent = white or `#16181b`,
  whichever is higher; nudge OKLCH lightness until ≥ 4.5:1; soft = 12 % over white;
  ink = darkened until ≥ 4.5:1 on white, `cloud-100` and soft). Invalid or empty
  `brand_color` falls back to the default (see open question 1).

## Data (stage 6)
- `organizations.brand_color text NULL` with `CHECK (brand_color ~ '^#[0-9a-f]{6}$')`
  (lowercase hex; the client normalises before saving).
- `organizations.cover_url text NULL` (new). `organizations.logo_url` already exists in
  production (schema snapshot 24.12) and is unused in `src/`; it becomes the salon logo.
- Public read: no RLS change. The salon page already reads `organizations` through the
  service role with an explicit column list (`page.tsx`, after public_read_pii); we add
  `brand_color, logo_url, cover_url` to that list. Nothing else becomes public; no PII.
- Writes: owners update their own row through the existing `owners_manage_own_org` policy
  (billing fields stay guarded by `guard_org_billing_fields`). Validation on the server:
  the DB `CHECK`, plus `salon-accent.ts` re-validates on render and falls back.
- Images: logo and cover go to Storage under `<org_id>/logo.*`, `<org_id>/cover.*`
  (bucket and policies checked in STEP 0; today only `avatars` is used, from the browser).
- SQL draft: `specs/002-redesign/sql/organizations_brand.sql` (STEP 0 read-only → STEP 1
  change → STEP 2 verify → ROLLBACK). Ruslan runs it himself, before the stage 6 release.

## Accessibility (must)
- Text ≥ 4.5:1 in both themes; large text, borders of controls and focus ≥ 3:1. Values are
  in the artifact (checked 24.12), the salon layer is guaranteed by `salon-accent.ts`.
- Status is not shown by hue alone: lightness, icon or text, and "cancelled" struck through.
- `prefers-reduced-motion: reduce` turns off transitions and animations (one global rule).
- Touch targets ≥ 44 px stay; visible focus ring (`focus-ring` token) on every control.
- Lime is never used as text or on light grounds (1.2:1); olive takes that role.

## Acceptance
- No hex colours left in `src/app/**` and `src/components/**` outside `globals.css`, Lexora,
  FieldMark and the salon accent inline variables (`grep` check in CI, stage 6).
- Each surface matches its artifact card at 360, 768 and 1280 px (screenshots in the PR).
- Contrast check passes on every changed page (script or axe), both themes.
- Logo 1d shows in the nav, footer, sidebar, favicon (16/32), iOS icon, OG image.
- A salon with `brand_color = #d7263d` shows red buttons with white text; with `#c9a84c`
  gold with `#16181b` text; with an invalid value the default; frozen booking flow works
  end to end (existing tests + a manual booking on the preview).
- `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` green on every PR.

## Rollout
Six PRs in order (plan.md). Each: branch → Vercel preview → Ruslan's review of the preview
→ "yes" → merge → smoke on prod. Stage 1 has no intended visual change except the body font
(Arial → Geist). The dashboard change (stage 5) is the one owners will notice: see open
question 2. SQL runs only before stage 6.
Rollback: revert the PR (no data migration except stage 6; its ROLLBACK drops the two
columns only if empty, see the SQL).

## Open questions (for Ruslan)
1. Default salon accent when `brand_color` is empty: keep gold `#c9a84c` for existing
   salons (their clients see no surprise; recommended) or neutral graphite?
2. Dashboard dark → light: (a) ship with a one-time "New look" notice in the dashboard
   (recommended, no email); (b) plus a Light/Dark switch in settings for one release
   (tokens make it cheap: about +0.5 day); (c) email owners before (needs your "yes" to send).
3. Lime on graphite is a common tech pattern (the artifact flags it). Colour is still
   marked "proposed": confirm before stage 1, because every later stage depends on it.
4. Pending branches (rate-limit, review-leftovers, signup-attribution) touch
   `dashboard`, `onboarding`, `signup`, `HomeClient`, `salon/[slug]/page.tsx`: merge them
   before stage 3 to avoid conflicts.
