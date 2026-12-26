-- Spec 005: clients cancel or reschedule their booking through a link (/b/<token>).
-- Not run by the agent. Ruslan runs it by hand in the Supabase SQL Editor, in order 0 → 1 → 2.
-- Until it runs, the feature stays hidden (no links in messages, /b/* is 404, no Settings field).
-- No existing data changes.

-- ══ STEP 0 — read-only. Expected: booking_links_exists = false, cancel_window_column = 0 ══
SELECT to_regclass('public.booking_links') IS NOT NULL AS booking_links_exists,
       (SELECT count(*) FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'organizations' AND column_name = 'cancel_window_hours') AS cancel_window_column;

-- ══ STEP 1 — the change ══
BEGIN;

-- One row per link sent (confirmation, reminder, ...). Only the SHA-256 of the token is stored.
CREATE TABLE IF NOT EXISTS public.booking_links (
  token_hash  text        PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  booking_id  uuid        NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS booking_links_booking_idx ON public.booking_links (booking_id);
-- RLS on and no policies: only the service role (server routes) can read or write.
ALTER TABLE public.booking_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.booking_links FROM anon, authenticated;

-- How many hours before the visit a client may still cancel or move it (owner sets 0–48 in Settings).
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS cancel_window_hours smallint NOT NULL DEFAULT 2
  CHECK (cancel_window_hours BETWEEN 0 AND 48);

COMMIT;

-- ══ STEP 2 — check. Expected: true, true, false, 2 ══
SELECT to_regclass('public.booking_links') IS NOT NULL AS booking_links_exists,
       (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.booking_links'::regclass) AS rls_on,
       has_table_privilege('anon', 'public.booking_links', 'SELECT') AS anon_can_read,
       (SELECT column_default FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'organizations' AND column_name = 'cancel_window_hours') AS window_default;

-- Rollback (only if needed):
-- DROP TABLE IF EXISTS public.booking_links;
-- ALTER TABLE public.organizations DROP COLUMN IF EXISTS cancel_window_hours;
