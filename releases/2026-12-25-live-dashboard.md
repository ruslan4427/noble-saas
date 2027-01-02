---
id: live-dashboard
date: "2026-12-25"
status: live
audience: barber
title: Your schedule updates by itself
one_liner: New, cancelled and moved bookings show up on the dashboard without reloading the page.
facts:
  - "The web dashboard updates on its own when a booking is added, cancelled or moved."
  - "A new booking shows a short notice with the client's name and the time, and the new rows are highlighted."
  - "If the live connection drops, the dashboard still refreshes every 45 seconds while it is open and when you come back to the tab."
forbidden_claims:
  - "Phone push notifications for owners (that is the business app, still in beta)."
  - "Sound alerts."
  - "Barbers have their own logins (only the owner account signs in today)."
  - "The clients, phone numbers or bookings in the screenshots are real (they are invented demo data)."
screenshots:
  - releases/media/live-dashboard/new-booking-desktop.jpg
  - releases/media/live-dashboard/new-booking-phone.jpg
demo_url: null
cta_url: "https://www.noblelink.app/?utm_source=instagram&utm_medium=social&utm_campaign=live-dashboard"
---
PR #50 (2026-12-25). Realtime is NOT delivering bookings changes on production (probe 2027-01-02: a test row inserted in
the demo salon reached neither the owner nor a service-role subscriber, so public.bookings is not in the supabase_realtime
publication; "Subscribed" on 2026-12-30 only proved the socket works). Until specs/004-live-dashboard/sql/bookings_realtime.sql
is applied, updates arrive through the 45 s poll (20-25 s in the 01.01 recording). Do not say "instantly".
Screenshots (2026-12-31): local run against synthetic data for
the demo salon "Oakline Barbers - DEMO SHOP" (invented clients, 555-010x numbers), no production data. Verified in: src/lib/bookings-live.ts,
src/app/dashboard/page.tsx.
