-- Live dashboard: let Supabase Realtime send bookings changes to the owner's dashboard.
-- Not run by the agent. Ruslan runs it by hand in the Supabase SQL Editor, in order 0 → 1 → 2.
-- Optional: without it the dashboard still updates (on tab focus and every 45 s). With it, updates are instant.
-- Realtime postgres_changes respect RLS: an owner only receives rows they can already SELECT.
-- Changes no data.

-- ══ STEP 0 — read-only. Expected: 0 rows (bookings not yet published). ══
SELECT schemaname, tablename FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'bookings';

-- ══ STEP 1 — the change ══
ALTER PUBLICATION supabase_realtime ADD TABLE public.bookings;

-- ══ STEP 2 — check. Expected: 1 row (public, bookings). ══
SELECT schemaname, tablename FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'bookings';

-- Rollback (only if needed):
-- ALTER PUBLICATION supabase_realtime DROP TABLE public.bookings;
