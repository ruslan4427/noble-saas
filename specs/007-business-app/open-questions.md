# Spec 007 · Open questions

## Decided by Ruslan (2026-12-27, via the Office)
- **Spec approved.** Development of spec 007 may go on stage by stage, PR after each.
- **Name:** "Noble Booking Business"; bundle and package `app.noblelink.business`.
- **Account deletion:** the salon is switched off at once (booking page gone, Stripe subscription cancelled).
  After 30 days the salon, its bookings and photos are deleted for good.
- **Barbers' own logins (roles):** stage 2, after the MVP.
- Still needs a separate "yes": running SQL; Vercel, Supabase, Twilio and Stripe settings; App Store Connect and
  Play records and builds; any new paid service.

## Open (defaults proposed)

1. **Store name.**
   - **Default:** "Noble Booking Business"; bundle and package `app.noblelink.business`.
   - **Alternative:** "Noble Business" with the subtitle "Bookings for barbers".
   - **Avoid:** "Noble for Barbers" (close to the existing "Noble Barber") and "Noble Pro" (an existing
     "NoblePro" app).
   - Google Play availability is not checked yet.
2. **Separate app or one app.**
   - **Default:** a separate business app; the client app stays parked (research.md §2).
3. **Barbers' own logins (roles).**
   - **Default:** stage 2, after the MVP. Today staff have no accounts.
   - Proposal for later:
     - the owner invites a barber by email;
     - the barber sees only their own calendar and clients;
     - they cannot see prices or revenue of others, or change salon settings;
     - needs a `staff_members(user_id, org_id, staff_id, role)` table and RLS by `staff_id`.
4. **Payments if Apple rejects "no IAP" (3.1.3(b)).** Options:
   - **(a)** Remove the US link too, and argue that the app is a free companion for existing accounts.
   - **(b)** Add an IAP subscription at the same price on iOS, with Apple taking 15% (Small Business Program).
     Stripe stays on the web.
   - **(c)** Create salons only on the web, and the app is for daily work only. This weakens the "create from the
     phone" metric.
   - **Default:** try the MVP as specified; on rejection, (a) first, then (b).
5. **What account deletion does.**
   - **Default:**
     1. The app shows what will happen and asks the owner to type the salon name.
     2. The Stripe subscription is cancelled right away.
     3. The booking page goes offline (the salon is unpublished).
     4. Future bookings are cancelled, and clients get the usual cancellation message ("the salon cancelled").
     5. The owner's login is deleted at once.
     6. The salon data (services, staff, clients' booking records, photos) is deleted after **30 days**. This
        allows recovery on request and the export the owner may want.
   - **Alternative:** keep booking records for 3 years as the privacy policy says today.
   - Needs Ruslan's choice. The Privacy Policy and `/account/delete` get an owner section either way.
6. **Push to the owner and SMS.**
   - **Default:** push in addition to the owner emails. No SMS to owners. Each push type can be turned off.
7. **Android at launch.**
   - **Default:** iOS and Android together, as Expo builds both.
   - Google Play account owner question: as in spec 006, still open.
8. **Analytics.**
   - **Default:** owner sign-ups get `source = app|web`. Weekly active owners are counted from `owner_devices.last_seen_at`.
   - No third-party analytics SDK in the app, so the privacy labels stay simple.
