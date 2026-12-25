# Spec 001: bookings are created on the server

Status: approved 2026-12-24, implemented in feat/server-booking · Class: L

## Problem
Bookings are written from the browser. The server-side checks in
`lib/booking-validation.ts` (vacation, day off, working hours, break, calendar block,
overlap) and price/duration lookup are not part of that path, and `start_time` is computed
in the visitor's browser timezone instead of the salon's (reminders and the overlap
constraint shift when the two differ).

## Goal
One way to create a booking: `POST /api/bookings` on the server, with all checks and
prices applied there. Browser clients no longer write to `bookings` directly.

## Out of scope
Online payment/deposits, client accounts, editing a booking by the client, redesign of the page.
Frozen slot logic in `SalonClient.tsx` (CLAUDE.md "Stable Logic") stays as is.

## Design
1. Request: `{ org_slug | org_id, master_id, service_id, date: YYYY-MM-DD, time: HH:MM,
   client_name, client_phone (E.164), client_email?, sms_consent: boolean }`.
   No price, duration, status or timestamps from the client.
2. Server (service role):
   - master is active and belongs to the org; service is active and belongs to the org;
     price and duration come from `services`;
   - `start_time = localToUtcMs(date, time, org.timezone)` (fixed and tested 24.12),
     `end_time = start + duration`;
   - `validateBookingSlot(...)`; reject past slots;
   - insert with status `confirmed`; the exclusion constraint `bookings_no_staff_overlap`
     is the final race guard (23P01 -> 409 `SLOT_OCCUPIED`);
   - then send notifications (today's `/api/email/booking` logic moves here; that route goes away).
3. Abuse limits: per IP and per phone, e.g. 5 bookings / 10 min / IP, 3 active future
   bookings per phone per salon (storage: a small Supabase table or Vercel KV; to decide).
4. Client: `handleConfirm` in SalonClient calls the endpoint and maps 409 to the existing
   "slot taken" flow. Slot rendering is unchanged.
5. DB (after the new page is live): `DROP POLICY "anyone_can_insert_booking"`,
   `REVOKE INSERT ON bookings FROM anon`. Keep `booked_slots()` for availability.
6. One definition of an "active" booking (`confirmed`, `pending`) for the exclusion
   constraint, the unique index and `booked_slots()` (today they differ).

## Acceptance
- Anon REST `POST /rest/v1/bookings` -> 401/403.
- Booking a valid slot works from a phone in another timezone; `start_time` equals the
  salon-local time in UTC.
- Booking on a vacation day, outside hours, in a break, on a block, in the past -> 409/400.
- Two parallel requests for one slot -> one 200, one 409.
- Price in the booking equals the service price whatever the client sends.
- Unit tests for the handler with a mocked Supabase client; one Playwright smoke on
  `/salon/<test-slug>`.

## Rollout
Deploy code (endpoint + page) -> smoke test -> run the DB step 5 -> re-test.
Rollback: re-create the policy (SQL kept next to the migration).

## Open questions
- Rate-limit storage: Supabase table vs Vercel KV/Upstash (cost, plan).
- Keep `pending` status at all? (No code creates it today.)
