# Spec 006 · Noble client app ("My salons")

Status: **PARKED 2026-12-27** (Ruslan, via the Office). Stage 1 is built (#62–#66) and build 0.1.0 (1) is in
TestFlight (App Store Connect "Noble Booking", `app.noblelink.client`, internal group). No new work on it.
`CLIENT_APP_ENABLED` stays on in Production. Why: clients do not need an app. They find the salon on Instagram or
Google Maps and book through the link; the app is only for the few who book often. Owners and barbers do need an
app: see spec 007 (`specs/007-business-app/`).

Earlier status: **approved by Ruslan 2026-12-26** (via the Office). Expo/React Native; push replaces SMS and SMS is the fallback;
the same Apple Developer account as Lexora. Other defaults: open-questions.md. Class L.

## Problem
A client who books through a salon's Instagram link gets an email/SMS and a `/b/<token>` link. They have no place
that remembers their salons, their barber, their usual service or their past visits. Every repeat booking starts
from the Instagram bio again, and every reminder is an SMS we pay for.

## Decisions already taken (Ruslan, 2026-12-26)
1. **Two apps, not one.**
   - Barbers and owners stay on the **web** (dashboard, as today).
   - Clients get the **Noble** app (iOS and Android).
   - A barber app (push on new bookings, today's calendar) is **stage 3**. This spec only outlines it.
2. **Stage 1 is "my salons", not a marketplace.**
   - The client arrives from a link, an email, or the "You're booked!" screen ("Get the app").
   - Only the salons where they already booked are shown.
3. A **catalog or search of salons is stage 2**. It comes once one city has about 15–20 salons, and each salon opts in to
   being listed. Outlined only.
4. **The web stays the main entry.** The Instagram link and booking without an app or an account keep working
   exactly as today. The app is an extra for returning clients, never a wall.

## What we build (stage 1)
1. **Sign-in by phone number (OTP).**
   - Only US/Canada numbers (+1) at launch.
   - No password, no email login and no social login (this also means Sign in with Apple is not required, see
     research.md).
   - Name is asked once, then prefilled.
2. **My bookings.**
   - Upcoming and past visits in every Noble salon where this phone number booked: salon, barber, service, date and
     time, price, status.
   - Past bookings appear only **after the number is confirmed by OTP** (see "Linking past bookings").
3. **Book again in one tap ("same as last time").**
   - It opens the salon with the same service and barber chosen. The client picks a time and confirms.
   - Name and phone are already filled.
   - Uses the same server booking path as the web (`POST /api/bookings`).
4. **Cancel and reschedule** with the spec 005 rules and server logic: same barber and service, the salon's window
   (default 0 = until the visit starts), the same notifications to owner and client.
5. **Push reminders instead of SMS.**
   - When the app has push permission for this account, the 2-hour reminder goes as a push, not an SMS. Email stays.
   - If push is off, or the token is invalid, the SMS goes as today, under today's consent rules.
   - Confirmations and changes also come as push. Once the client has an enabled push device, SMS is sent only
     when the push fails or the device is gone (Ruslan's decision).
6. **Favorites.** Star a salon or a barber; favorites are shown first.
7. **Saved AI looks (spec 003).**
   - A look that the client attached to a booking is saved to their account only if they tick "Save to my Noble
     app".
   - It is kept until they delete it or delete the account; the salon's copy keeps the spec 003 retention.
   - Shown in the app; it can be attached to the next booking.
8. **Get the app.**
   - "You're booked!" screen, the confirmation email and `/b/<token>` show a small "Get the Noble app" link (store
     badges on desktop, a single store button on phones).
   - It is never a modal and never blocks anything.
9. **Universal links / App Links.**
   - `https://www.noblelink.app/salon/<slug>` and `/b/<token>` open the app when it is installed; otherwise the
     website opens as today.
10. **Account deletion inside the app** (Settings → Delete account), required by Apple and Google. It is also
    available on the web at `/account/delete` after OTP, for Google Play's web deletion requirement.

## Linking past bookings (security)
- Bookings stay owned by the salon. The app never reads the `bookings` table directly.
- Server routes `/api/client/*` use the service role. They return bookings where `client_phone` equals the
  **verified** phone of the signed-in account (`auth.users.phone` with `phone_confirmed_at` set).
- History limit: only bookings created in the last **12 months**. This limits what a new owner of a recycled number
  can see.
- Each booking shows what the client already received in their own messages: no notes added by the salon, no other
  clients' data.
- A booking made in the app stores `client_account_id`. A booking made on the web is matched by phone only after an
  OTP.
- Changing the phone number in the app means a new OTP. Bookings under the old number disappear from the app.

## Not in stage 1
- Catalog, search or map of salons (stage 2).
- Payments, deposits or tips in the app.
- Chat with the barber.
- Reviews.
- Barber app (stage 3).
- Loyalty programmes.
- Booking for another person (later).

## Stage 2 (outline): catalog
- A salon opts in under Settings → "Show my salon in the Noble app" (default off).
- Listing fields: name, photo, address, city, services and prices, "Our work" photos (#56).
- Search by city or near me (location permission only when asked).
- Launch per city when it has 15 or more opted-in salons.
- Needs moderation rules and its own App Store review notes.

## Stage 3 (outline): barber app
- Push on new, cancelled and moved bookings, today's calendar, mark no-show.
- Same repo and the same API with an owner session.
- Separate store listing ("Noble for Barbers"). Not designed here.

## Success metrics (first 90 days after release)
- **App installs after booking:** share of distinct client phones that sign in to the app within 30 days of a web
  booking. Target: 15% or more.
- **Repeat bookings through the app:** share of repeat bookings (same phone, same salon) made in the app. Target:
  30% or more of repeat bookings by day 90.
- **SMS saved:** reminders and confirmations delivered as push instead of SMS, per month, and dollars saved
  (count × the Twilio cost per SMS).
- **Client-side changes:** share of cancellations and reschedules done in the app instead of by phone.
- **Guard rails:**
  - The web booking conversion rate does not drop.
  - OTP cost per signed-in client stays under $0.10 (watch for SMS pumping).
  - No booking data is shown to the wrong phone. Every incident is a P0.

## Without the SQL / without the app
- The web works unchanged if the app does not exist or the SQL is not run.
- The `/api/client/*` routes answer 404 until the tables exist.
- The "Get the app" link is hidden until the store URLs are set in configuration.

## Not changed
- Web booking flow and the frozen SalonClient functions.
- Owner auth (email + password + email OTP).
- `POST /api/bookings` validation.
- The SMS consent text.
- noble-growth.
