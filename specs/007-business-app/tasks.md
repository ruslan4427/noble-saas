# Spec 007 · Tasks. Nothing starts before Ruslan's "yes" on the spec.

## 2a · Foundation (2 weeks)
- [x] `mobile-core/` extracted from `mobile/` (theme, ui, format, supabase, session, api, push); the client app keeps working
- [x] `mobile-business/` skeleton: Expo SDK 58, expo-router, app.json (`app.noblelink.business`), icons from the mark, CI job, vercel ignore
- [x] sign up / verify email (OTP) / sign in / reset, via the existing `/api/auth/*`; refuse `role = client`
- [x] `shared/owner-api.ts`; `GET /api/owner/me` (subscription status, `billing_link` switch)
- [x] `sql/owner_devices.sql` (Ruslan runs it, separate "yes"); `POST/DELETE /api/owner/devices`; `src/lib/push/expo.ts` shared sender
- [x] push to the owner on new (`notify.ts`) and client cancel / move (`manage.ts`), per-type switches; tests. Owner-side changes from the dashboard do not push the owner
- [ ] RLS review for a Bearer-session owner (salon, staff, services, schedule, blocks, storage)

## 2b · Calendar (2 weeks)
- [x] `POST /api/owner/bookings` (manual booking), `PATCH /api/owner/bookings/:id` (move, status), `POST …/cancel`; tests. Logic in `src/lib/booking/owner.ts`; owner cancel now tells the client (email, SMS with consent, app push) unless `notify_client: false`
- [x] web dashboard moved onto these routes (no direct booking writes, no browser calls to `/api/email/*`, `/api/sms/send`)
- [x] app: day view (14 days, filter by barber), booking details (call / text), done / no-show, new booking, move, cancel; notification tap opens the booking
- [x] app: week view, block hours, days off (barber vacation or salon closed), walk-in earlier today (12 h, as the API)
- [ ] app: AI look in booking details (moved to 2d with the AI settings)
- [x] live updates (realtime on bookings by org + foreground + 45 s poll)

## 2c · Salon setup (1.5–2 weeks)
- [x] onboarding: name + slug (reserved names), category, timezone, owner name, hours, AI consultant terms; phone and address in Salon details
- [x] hours (per barber, breaks), services, barbers (name, role; plan limit via /api/staff)
- [x] barber and owner photo from the camera or the library (512 px JPEG, `avatars` bucket as the web)
- [ ] salon logo: no logo field on the web yet (decide later); "Our work" photos are in 2d
- [x] booking link: copy, share sheet; QR full screen, save to Photos
- [x] first TestFlight steps for Ruslan: `testflight.md`

## 2d · Clients, AI, billing, deletion (1 week)
- [x] `GET /api/owner/clients`; list with search; client → their bookings
- [x] AI consultant settings; "Our work" from the camera
- [x] subscription status; billing link behind the OWNER_BILLING_LINK switch; neutral text otherwise
- [x] account deletion flow (per open-questions.md §5): DELETE /api/owner/account, purge after 30 days behind OWNER_PURGE_ENABLED, SQL `sql/owner_deletion.sql`; `/account/delete` owner section; Privacy §6

## 2e · Stores (1–1.5 weeks)
- [x] store listing texts, App Privacy and Data safety answers, screenshot plan (`store-listing.md`)
- [ ] screenshots with synthetic data (after the demo account exists)
- [x] review demo account: steps and review notes (`review-demo.md`)
- [ ] demo account created by Ruslan on prod
- [ ] TestFlight + Play internal → Ruslan → review fixes → release with "yes"
- [x] metrics plan (`metrics.md`): what is measurable now, proxy query
- [ ] metrics instrumentation (`created_via`, app-seen, `created_by`): needs SQL and «так»
