# Database changes

Production project: see `NEXT_PUBLIC_SUPABASE_URL` (never commit keys).

## Today (until a baseline exists)
- Files in `supabase/migrations/*.sql` are run by hand in the Supabase SQL Editor.
  They are NOT ordered and NOT tracked; several were applied partly or not at all.
- `schema-snapshot.md`: columns of every table as of 2026-12-24 (from the API, read-only).
  It has no constraints, indexes, policies, triggers or functions.

## Target
1. Baseline: `SUPABASE_DB_URL=... scripts/schema-dump.sh` writes `supabase/schema.sql`
   (schema only, no data; read-only on the database). Commit it as the starting point.
2. New changes only as `supabase/migrations/YYYYMMDDHHMM_short_name.sql`, each with
   STEP 0 (read-only checks) -> STEP 1 (change, one transaction) -> STEP 2 (verify) -> ROLLBACK.
3. After the baseline, move to the Supabase CLI (`supabase migration list/up`) so applied
   state is recorded in the database, not in our memory.

## Known drift (2026-12-24)
- `organizations.telegram` is read by the booking page but does not exist in production
  (`organizations_telegram.sql` not applied).
- `bookings.date` is `text`; `create_booking()` declares `p_date date`.
- Active-slot status differs between the exclusion constraint, the unique index and
  `booked_slots()` (see specs/001-server-booking.md).
- `calendar_blocks.sql` and `enable_rls.sql` both create policies for the same table.
- No CREATE TABLE in the repo for: organizations, staff, services, bookings,
  billing_events, email_otps, onboarding_progress, plans, subscriptions.
