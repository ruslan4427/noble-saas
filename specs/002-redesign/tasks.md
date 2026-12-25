# Spec 002 tasks

Every PR: branch from `main` · `npm run typecheck` · `npm run lint` · `npm test` ·
`npm run build` · Vercel preview · screenshots at 360 / 768 / 1280 px next to the artifact
card · contrast check of changed pages (both themes where used) · keyboard pass (Tab order,
visible focus) · reduced-motion check (macOS "Reduce motion" on) · Ruslan's "yes" before merge
· smoke on prod after merge · revert plan = `git revert` of the merge commit.

## PR 1 · Foundation
- [ ] Tokens from artifact `tokens.json` into `globals.css` `@theme` (primitives + semantic, light/dark)
- [ ] Aliases `--color-noble-*` kept, marked deprecated
- [ ] Remove `prefers-color-scheme` `:root` block and `body { font-family: Arial }`
- [ ] `data-theme="light"` on `<html>` in `layout.tsx`
- [ ] `.tabular` utility; global `prefers-reduced-motion` rule
- [ ] Update `docs/DESIGN_SYSTEM.md` and CLAUDE.md "Design System" (pointer to the artifact)
- [ ] Fix stale dark values in the artifact's `migration.md`
- Check: pages look the same except the font (side-by-side screenshots of `/`, `/salon/<test>`, `/dashboard`)
- Risk: Geist metrics differ from Arial → line breaks in buttons/hero. Mitigation: screenshot diff of 6 key pages.

## PR 2 · Logo and assets
- [x] `src/components/Logo.tsx` (lockup / mark / small, `booking` descriptor)
- [x] `icon.svg`, `favicon.ico`, `apple-icon.png` (180), `manifest.ts`, `opengraph-image.png`
- [x] Replace typeset "Noble" in 15 files (list in plan.md)
- [x] Replace `public/noble-instagram-avatar.svg`
- Check: favicon 16/32 light and dark tab; iOS "Add to Home Screen"; OG preview in a messenger
- Risk: old favicon cached by browsers — harmless.

## PR 3 · Landing, pricing, marketing
- [x] `HomeClient.tsx`, `pricing/page.tsx`, `LangToggle.tsx` → dark tokens
- [x] `demo-booking`, `legal/**`, `sms-consent` → light tokens
- [x] No hex left in these files (except the sample salon colour in the hero mock, which is the barber layer)
- Check: Lighthouse a11y ≥ 95 on `/` and `/pricing`; CTA contrast; EN/ES toggle visible
- Risk: conversion of the landing. Mitigation: same copy and structure, only visual layer; compare signups for a week (attribution branch).

## PR 4 · Auth and onboarding
- [x] 6 pages to light theme; fields, errors, success states from the system
- [ ] Onboarding stepper; preview step placeholder for the salon accent
- Check: full signup → verify → onboarding on the preview with a test email; password reset flow
- Risk: OTP/verify screens regress (they share layout) → manual run of both flows.

## PR 5 · Dashboard, analytics, billing
- [ ] Shell: Sidebar (≥ bp-lg) / MobileTabBar, light TopNav with the logo (stage 5 kept the existing top bar + tabs, light; Sidebar/MobileTabBar later, to keep navigation unchanged)
- [x] Lists: DataTable / ListRow / StatusChip / Pagination / EmptyState / Skeleton
- [x] Calendar, blocks, schedule, capacity: staff and status colours from tokens
- [x] Billing and trial banner
- [x] "New look" dismissible banner (decision 2; no switch, no email)
- Check: owner day on the preview with a copy-safe test org (create, reschedule, cancel, block, edit schedule); 360 px
- Risk: owners notice the change most here. Mitigation: notice, same layout and navigation, Ruslan's own salon first.
- Risk: size (≈ 3,100 lines). Mitigation: two commits, reviewed separately.

## PR 6 · Salon page
- [ ] Ruslan runs `organizations_brand.sql` STEP 0 (send output) → STEP 1 → STEP 2 (any time: the code works with or without the columns)
- [x] `salon-accent.ts` + tests: on-accent choice, ≥ 4.5:1 for on-accent and ink on white/cloud-100/soft, empty/invalid input → the Noble system default (graphite), 3 reference colours (gold, red, blue) match the artifact values
- [x] `page.tsx`: reads `brand_color` in a separate query (missing column or invalid value → Noble default); inline `--nb-salon-*` on the `nb-salon` root. `logo_url`/`cover_url` display → 6b (needs Storage + image domains)
- [x] `SalonClient.tsx`: classes only; frozen functions untouched (diff reviewed for them)
- [ ] **6b** Dashboard settings: accent picker (presets + hex), live preview with auto text colour, logo and cover upload. Deferred: it writes a column that does not exist until the SQL runs
- [ ] CI grep: no new hex in `src/app`, `src/components` (Lexora/FieldMark excluded)
- Check: book on the preview for 3 salons with different colours; Instagram in-app browser (WebView) and Safari iOS; `slot-booked` still unclickable
- Risk: a barber picks an unreadable colour → handled by the auto text colour and ink; Risk: Storage policy too open → STEP 0 checks bucket policies first.
- Rollback: revert the PR; SQL ROLLBACK only if the columns are still empty.

- [x] `/api/stripe/cancel` + `checkout`: no 500 on a missing/malformed body (session first → 401, then 400), with tests

## Not in this spec
- Email templates (`src/lib/email.ts`) — follow-up spec.
- Instagram factory (noble-growth) templates — Ruslan's separate decision, exact changes, "yes".
