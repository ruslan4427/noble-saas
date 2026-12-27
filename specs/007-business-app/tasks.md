# Spec 007 · Tasks. Nothing starts before Ruslan's "yes" on the spec.

## 2a · Foundation (2 weeks)
- [ ] `mobile-core/` extracted from `mobile/` (theme, ui, format, supabase, session, api, push); the client app keeps working
- [ ] `mobile-business/` skeleton: Expo SDK 58, expo-router, app.json (`app.noblelink.business`), icons from the mark, CI job, vercel ignore
- [ ] sign up / verify email (OTP) / sign in / reset, via the existing `/api/auth/*`; refuse `role = client`
- [ ] `shared/owner-api.ts`; `GET /api/owner/me` (subscription status, `billing_link` switch)
- [ ] `sql/owner_devices.sql` → Ruslan runs it; `POST/DELETE /api/owner/devices`; `src/lib/push/expo.ts` shared sender
- [ ] push to the owner on new / cancel / move (in `notify.ts`), per-type settings; tests
- [ ] RLS review for a Bearer-session owner (salon, staff, services, schedule, blocks, storage)

## 2b · Calendar (2 weeks)
- [ ] `POST /api/owner/bookings` (manual booking), `PATCH /api/owner/bookings/:id` (move, status), `POST …/cancel`; tests
- [ ] web dashboard moved onto these routes (no direct booking writes, no browser calls to `/api/email/*`, `/api/sms/send`)
- [ ] app: Today, Week, booking details (call / text, AI look), new booking, move, cancel, block time, vacations
- [ ] live updates (realtime on bookings by org)

## 2c · Salon setup (1.5–2 weeks)
- [ ] onboarding: name + slug (reserved names), category, timezone, address, phone, AI consultant terms
- [ ] hours, services, barbers (photo from the camera)
- [ ] logo and photos from the camera or the library (resize, JPEG)
- [ ] booking link: copy, share sheet; QR full screen, save to Photos

## 2d · Clients, AI, billing, deletion (1 week)
- [ ] `GET /api/owner/clients`; list with search; client → their bookings
- [ ] AI consultant settings; "Our work" from the camera
- [ ] subscription status; US-storefront billing link behind the switch; neutral text elsewhere
- [ ] account deletion flow (per open-questions.md §5); `/account/delete` owner section; Privacy / Terms update

## 2e · Stores (1–1.5 weeks)
- [ ] store listing, App Privacy, Data safety (from `store-listing.md`), screenshots with synthetic data
- [ ] review demo account (salon with services and bookings)
- [ ] TestFlight + Play internal → Ruslan → review fixes → release with "yes"
- [ ] metrics: share of salons created in the app, weekly active owners in the app
