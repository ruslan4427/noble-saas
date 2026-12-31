---
id: manage-booking
date: "2026-12-25"
status: live
audience: client
title: Clients cancel or move their own booking
one_liner: Every booking message has a link where the client can cancel or move the visit, no account needed.
facts:
  - "The confirmation, reminder and reschedule messages (email, and SMS when the client agreed to SMS) include a personal manage link."
  - "On that page the client can cancel, or move the visit to another free time with the same barber and service."
  - "By default changes are allowed up to 2 hours before the visit; the owner can set 0-48 hours."
  - "After that window the page shows the salon's phone number instead of the buttons."
  - "A cancelled slot is free for other clients at once, and the owner gets an email about every cancel or move."
forbidden_claims:
  - "Clients can switch to a different barber or service from the link."
  - "Clients need an app or an account to manage the booking."
  - "Late-cancellation fees or deposits (not built)."
screenshots:
  - specs/006-client-app/ux-audit/manage-booking/2-cancel-confirm.jpg
  - specs/006-client-app/ux-audit/manage-booking/3-pick-new-time.jpg
demo_url: null
cta_url: "https://www.noblelink.app/?utm_source=instagram&utm_medium=social&utm_campaign=manage-booking"
---
Spec 005 (PRs #51, #52, polish #54/#57, 2026-12-25/26). SQL manage_booking.sql is applied (cancel_window_hours
and booking_links exist, checked read-only 2026-12-30). The screenshots are from the client app beta, which
draws the same page as the web /b/<token>. Verified in: specs/005-manage-booking/spec.md, src/lib/sms.ts,
src/lib/booking/manage.ts, src/lib/booking/manage-token.ts.
