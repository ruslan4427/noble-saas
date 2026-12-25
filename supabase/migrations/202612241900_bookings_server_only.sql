-- Spec 001: bookings are created only by the server (POST /api/bookings, service role).
-- Run ONLY AFTER the release with /api/bookings is live on www.noblelink.app and a test booking
-- through the salon page succeeded. Before that, the live page still inserts from the browser.
-- Run in Supabase SQL Editor. Nothing here deletes data.

-- ══ STEP 0 — read-only. Run first, keep the output (needed for rollback). ══
-- 0a. Policies on bookings.
SELECT policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies WHERE schemaname = 'public' AND tablename = 'bookings' ORDER BY cmd, policyname;
-- 0b. Table privileges of anon/authenticated on bookings.
SELECT grantee, privilege_type FROM information_schema.role_table_grants
WHERE table_schema = 'public' AND table_name = 'bookings' AND grantee IN ('anon', 'authenticated')
ORDER BY 1, 2;
-- 0c. Policies on OTHER tables that read bookings (REVOKE INSERT does not affect them, listed for the record).
SELECT tablename, policyname FROM pg_policies
WHERE schemaname = 'public' AND tablename <> 'bookings'
  AND (coalesce(qual, '') ~* 'bookings' OR coalesce(with_check, '') ~* 'bookings');

-- ══ STEP 1 — the change (one transaction) ══
BEGIN;
DO $$
DECLARE r record;
BEGIN
  -- Every permissive INSERT policy open to anon/public goes (owner policies use auth.uid() and stay).
  FOR r IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'bookings' AND permissive = 'PERMISSIVE'
      AND cmd = 'INSERT' AND (roles && ARRAY['anon', 'public']::name[])
      AND coalesce(with_check, '') !~* 'auth\.uid\(\)'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.bookings', r.policyname);
    RAISE NOTICE 'bookings: dropped INSERT policy %', r.policyname;
  END LOOP;
END $$;
REVOKE INSERT ON public.bookings FROM anon;
COMMIT;

-- ══ STEP 2 — verify ══
-- 2a. Expected: false.
SELECT has_table_privilege('anon', 'public.bookings', 'INSERT') AS anon_can_insert;
-- 2b. Expected: no INSERT policy for anon/public without auth.uid().
SELECT policyname, roles, cmd, with_check FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'bookings' ORDER BY cmd, policyname;
-- 2c. Manual: book on /salon/<slug> -> succeeds, owner email arrives. Dashboard shows the booking.
--     Anon REST POST /rest/v1/bookings -> 401/403.

-- ══ ROLLBACK (only if booking breaks) ══
-- BEGIN;
-- GRANT INSERT ON public.bookings TO anon;
-- CREATE POLICY "anyone_can_insert_booking" ON public.bookings FOR INSERT TO anon, authenticated WITH CHECK (true);
-- COMMIT;
-- (Restores the old path; only as a stopgap. Use the step 0a output if other policies were dropped.)
