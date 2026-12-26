# Spec 005 · Client manages their booking (cancel / reschedule)

Status: approved by Ruslan 2026-12-26 (via the Office). Class L.

## Problem
A client who booked through the salon page has no way to cancel or move the visit. They call the salon,
or they just don't come. The reminder email literally says "contact the salon directly".

## What we build
1. **Manage link** in every client message about a booking (confirmation email + SMS, reminder email + SMS,
   reschedule confirmation): `https://www.noblelink.app/b/<token>`. No account, no login.
2. **Booking page `/b/<token>`**: salon, barber, service, date/time, address, price. Buttons **Cancel** and
   **Reschedule**. Each action asks for confirmation. `noindex`, no caching.
3. **Cancel window**: the client can cancel or move up to N hours before the visit. Default N = 2. The owner sets
   0–48 in Settings. Later than that, the page says "Call the salon" with the phone number, and the buttons are gone.
4. **Reschedule** = another free slot with the same barber and the same service (same duration). The server uses
   the same slot checks as booking (`validateBookingSlot`: schedule, breaks, vacation, blocks, overlap, plus the DB
   exclusion constraint). The logic is moved into one shared function used by both the owner's drag-and-drop and
   the client. It is not copied.
5. **After an action**
   - Cancel: status `cancelled`, so the slot is free at once. The client's AI look is deleted right away (before
     this, the 15-min AI cron removed looks of cancelled bookings).
   - Reschedule: new date/time, `reminder_at` recalculated, `reminder_sent=false`.
   - The dashboard updates live (#50).
   - The owner gets an email: "Client cancelled" / "Client rescheduled" (old → new).
   - The client gets a confirmation email, plus an SMS if they agreed to SMS.
   - No reminder for a cancelled booking. The cron already sends only `confirmed`.
6. **All booking emails redone in the Noble style**: client confirmation, owner "new booking", reminder,
   reschedule (owner-initiated and client-initiated), cancellation; also trial-ending and payment. Graphite on a
   cool light ground, system sans (Geist is not loadable in mail clients), no gold, no serif, no ✂. The salon's
   name leads client mail; "Powered by Noble" in the footer. Plain-text part included.

## Security
- Token: 32 random bytes (256 bits), base64url, 43 characters. Only `sha256(token)` is stored, in table
  `booking_links`, one row per message sent (so the confirmation and reminder links both keep working).
- Expiry: the end of the visit day in the salon's timezone. On reschedule, every link of that booking moves to
  the new day.
- Lookup and actions are rate limited per IP with `rate_limit_hit`: 30 lookups per 10 min and 10 actions per
  10 min. A wrong token returns the same 404 page as an expired one.
- All writes go through server routes with the service role, after the token check. The client never sends a
  booking id.
- A state change is conditional (`status in (confirmed, pending)`), so a double click or a race cannot cancel
  twice or revive a cancelled booking.
- The page shows no phone or email of the client (only first name), so a leaked link exposes little.

## Out of scope
Changing barber or service, refunds or deposits, a client account, owner approval of client changes.

## Without the SQL
The code ships dark. If `booking_links` or `organizations.cancel_window_hours` is missing, no link is put in
messages, `/b/*` answers 404, and the Settings field is hidden. Emails still get the new design.

## Not changed
Booking creation (`POST /api/bookings`), the frozen SalonClient functions, the SMS consent text.
