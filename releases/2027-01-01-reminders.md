---
id: reminders
date: "2027-01-01"
status: live
audience: owner
title: Clients get a reminder before the visit
one_liner: "Before each booking the client gets a reminder with a link to reschedule or cancel, no account needed."
facts:
  - "Every booking gets a reminder, with nothing to switch on: it is scheduled for 2 hours before the visit."
  - "By email when the client left an email address at booking (email is optional on the booking page)."
  - "By SMS only when the client ticked the SMS consent box; STOP turns SMS off."
  - "Clients who use the noblelink client app (beta) get it as a push instead of SMS."
  - "Each reminder has the client's personal manage link: reschedule or cancel without an account."
  - "No reminder is sent once the visit has started, and never twice for the same booking."
  - "A booking made less than 2 hours before the visit gets no reminder, only the confirmation."
forbidden_claims:
  - "The reminder arrives exactly 2 hours before (it is scheduled for then, but the sending job runs a few times a day today, so it can come later or be skipped)."
  - "Every client gets an SMS (SMS needs the client's consent, and the client may leave no email either)."
  - "Reminders cut no-shows by a specific percentage (we have no measured figure)."
  - "The owner can choose when reminders go out (the 2-hour timing is fixed)."
  - "Owners get push notifications about new bookings (that is the business app, beta)."
screenshots: []
demo_url: null
cta_url: "https://www.noblelink.app/?utm_source=instagram&utm_medium=social&utm_campaign=reminders"
marketing_hook: "Your clients get a reminder with a reschedule link. No app needed."
---
Checked 2027-01-01 against the code and production (read-only). reminder_at = start - 2 h is set in
src/lib/booking/request.ts, src/lib/booking/owner.ts and src/lib/booking/move.ts; sending is
src/app/api/cron/reminders/route.ts (email via Resend, then push-or-SMS via src/lib/client/push.ts, SMS needs a row
in sms_consent). The job is called by .github/workflows/cron.yml, set to every 15 minutes, but GitHub actually ran it
32 times from 2026-12-25 to 2027-01-02, every 3.5-11 h (median 6.7 h). Past bookings 25-28.12 booked 2 h+ ahead:
7 of 14 got a reminder, 9-104 min before the visit; the rest were skipped. Until the scheduler is fixed, do not
show a time in posts. Whether Twilio SMS is enabled in production was not checked.
