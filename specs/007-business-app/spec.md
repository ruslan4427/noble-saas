# Spec 007 · Noble for barbers and salons (business app)

Status: **draft, waiting for Ruslan's "yes"**. Spec only. No code before a separate "yes". Class L.

## Problem
Owners and barbers run Noble from the web dashboard. On a phone that means a browser tab: no push when a client
books, cancels or moves, no quick "who is next today", and a new salon has to be set up from a laptop. Clients do
not need an app (spec 006 is parked for that reason): they find the salon on Instagram or Google Maps and book by
the link. The salon side does: it is in the app every day.

## Who
- **Owner** (the account that created the salon, `organizations.owner_id`). MVP user.
- **Barber / staff member.** Today staff are rows without a login. Their own access (see only their own calendar)
  is stage 2, see open-questions.md §3.

## What we build (MVP)
1. **Sign up and sign in like on the web.**
   - Email + password, with our email OTP to confirm the email (`/api/auth/signup`, `send-otp`, `verify-otp`).
   - Forgot password through the existing reset flow.
   - No social login, so Sign in with Apple is not required (Apple 4.8: the app uses only our own account system).
   - The same account works on the web and in the app.
2. **"Create your salon" from the phone.**
   - Name and link (slug, the same rules and reserved names as the web), category, timezone, address, phone.
   - Opening hours, services (name, price, duration), barbers (name, role, photo).
   - Logo and photos from the camera or the photo library.
   - The AI consultant is on by default, with the same terms screen as web onboarding (spec 003 A2).
3. **Booking link and QR.**
   - The salon's link with a copy button and the system share sheet (Instagram bio, WhatsApp, SMS).
   - A QR code for the link, shown full screen, saved to Photos as an image (for the mirror or the counter).
4. **Calendar.**
   - Today (default) and week, per barber or all.
   - Booking details: client, phone (tap to call or text), service, price, note, AI look if shared (spec 003).
   - **Manual booking** for walk-ins and phone calls: same slot rules as online.
   - **Move** and **cancel**, with the same client messages as today (email / SMS / push).
   - **Block time** (break, day off) and vacations.
   - It updates live (the web already uses realtime on bookings, spec 004).
5. **Push to the owner** on a new booking, a cancellation or a move by the client. A setting turns each type off.
   Emails to the owner stay as today.
6. **Clients list.** Everyone who booked: name, phone, number of visits, last visit. Search. Tap → their bookings.
   Read-only in the MVP.
7. **AI consultant settings and "Our work".** The same settings as the dashboard (spec 003 A3). Add work photos
   from the camera.
8. **Subscription status.** Trial days left, plan, active or past due. Manage billing on the web (see "Payments").
9. **Account deletion in the app** (Apple 5.1.1(v), Google Play). What happens: open-questions.md §5.

## Not in the MVP
- Staff logins and roles (stage 2).
- Payments in the app, deposits, no-show fees.
- Editing clients, notes about clients, marketing messages.
- Analytics screens (the web keeps them).
- Android tablet or iPad layouts beyond "it works".

## Payments (summary; details in research.md §4)
- Stripe on the web stays the only way to pay. The app shows the status.
- **iOS, US storefront:** since May 2025 an app may link out to its own web checkout without an entitlement or
  commission. The commission question is back in court (Ninth Circuit, Dec 2025; Supreme Court, 2026), so the link
  must be easy to switch off remotely.
- **Other iOS storefronts and Google Play:** no purchase button and no "buy on the web" call to action. The app is
  consumption-only: sign in, use what you have. A neutral "Billing is managed in your account on the web" line,
  without a link, is the fallback everywhere.
- In-app purchase is not offered in the MVP. If review insists, the plan is in open-questions.md §4.

## Success metrics
- **Share of new owners who created their salon from the phone** (signup source = app): target 40% of new salons
  in the first 3 months after release.
- **Weekly active owners in the app** (opened it at least once in the week) / all active salons: target 60%.
- Supporting:
  - push opt-in rate of owners (target 80%);
  - median time from install to a working booking link (target under 10 minutes);
  - manual bookings per salon per week;
  - crash-free sessions ≥ 99.5%.

## Stages and estimate (one agent, ~8–9 weeks)
| Stage | What | Estimate |
|---|---|---|
| 2a | App skeleton (Expo, `mobile-business/`), shared mobile core, sign up / in / reset, owner devices + push on new / cancel / move | 2 weeks |
| 2b | Calendar today / week, details, manual booking, move, cancel, block time; `/api/owner/bookings*` and the web dashboard moved onto the same routes | 2 weeks |
| 2c | Create salon, hours, services, barbers, logo and photos from the camera, link + QR + share | 1.5–2 weeks |
| 2d | Clients list, AI settings, Our work from the camera, subscription status, account deletion | 1 week |
| 2e | Store listings, screenshots, TestFlight / Play internal, review fixes, release with "yes" | 1–1.5 weeks |

## Rules carried over
- Nothing in the stores, no new paid services, and no Vercel / Supabase setting changes without Ruslan's "yes".
- SQL in files that Ruslan runs; the code works (feature off) before the SQL.
- The frozen SalonClient functions are not touched. The SMS consent text is not changed.
- The public repo: no team IDs, keys or personal data in commits.
