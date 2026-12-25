-- Security hardening (2026-12-24, follow-up to the 24.12 review). Run AFTER public_read_pii.sql.
-- Run in Supabase SQL Editor. Nothing here deletes data. Step 1 is one transaction and aborts
-- itself (nothing applied) if a safety check fails.
--
-- 1. organizations billing fields (sub_status, plan_id, trial_ends_at, stripe_*, current_period_end,
--    cancel_at_period_end): only the server (service role / SQL Editor) may write them.
-- 2. bookings: anon/public SELECT policies that are not owner-scoped are dropped (incl.
--    anon_select_recent_bookings: it shows every salon's bookings for a short window; the booking
--    page inserts without reading back and gets busy slots from booked_slots()). Duplicate
--    anon INSERT policies are dropped, one is kept (the page still inserts until spec 001).
-- 3. sms_consent: written only by the server -> all non-SELECT policies dropped, anon writes revoked.
-- 4. calendar_blocks.reason / vacation_blocks.note: anon reads only the columns the booking page uses.
-- 5. create_booking(): unused by the app; SECURITY DEFINER without fixed search_path -> server only.
--
-- Trap avoided (see public_read_pii.sql 1b): no table-level REVOKE SELECT on a table that some
-- {public}/anon policy reads in a subquery. Step 1 checks this before touching grants.

-- ══ STEP 0 — read-only. Run first, keep the output. ══
-- 0a. Every policy in public (roles, permissive, command, expressions).
SELECT tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies WHERE schemaname = 'public' ORDER BY tablename, cmd, policyname;

-- 0b. Policies on OTHER tables whose expressions read calendar_blocks / vacation_blocks.
--     Expected: 0 rows (otherwise step 1 aborts by itself).
SELECT tablename, policyname, roles FROM pg_policies
WHERE schemaname = 'public' AND tablename NOT IN ('calendar_blocks', 'vacation_blocks')
  AND (coalesce(qual, '') ~* '(calendar_blocks|vacation_blocks)'
       OR coalesce(with_check, '') ~* '(calendar_blocks|vacation_blocks)');

-- 0c. What step 1 will drop on bookings / sms_consent (dry run).
SELECT tablename, policyname, permissive, roles, cmd, qual, with_check,
       CASE
         WHEN tablename = 'bookings' AND cmd = 'SELECT' THEN 'DROP: public read, not owner-scoped'
         WHEN tablename = 'bookings' AND cmd = 'INSERT' THEN 'INSERT: keep one, drop duplicates'
         WHEN tablename = 'sms_consent' THEN 'DROP: server-only writes'
       END AS plan
FROM pg_policies
WHERE schemaname = 'public' AND permissive = 'PERMISSIVE'
  AND (roles && ARRAY['anon', 'public']::name[])
  AND (
        (tablename = 'bookings' AND cmd = 'SELECT' AND coalesce(qual, '') !~* 'auth\.uid\(\)')
     OR (tablename = 'bookings' AND cmd = 'INSERT')
     OR (tablename = 'sms_consent' AND cmd <> 'SELECT')
  )
ORDER BY 1, 2;

-- 0d. Defaults of the billing columns (expected: sub_status 'trialing', plan_id 'starter',
--     trial_ends_at now()+14 days or NULL). If plan_id/sub_status defaults differ, adjust the
--     INSERT check in 1.1 before running step 1.
SELECT column_name, column_default
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'organizations'
  AND column_name IN ('sub_status','plan_id','trial_ends_at','stripe_customer_id','stripe_subscription_id',
                      'current_period_end','cancel_at_period_end')
ORDER BY 1;

-- 0e. Triggers on organizations (one that sets trial_ends_at on insert is fine).
SELECT tgname, pg_get_triggerdef(t.oid) FROM pg_trigger t
WHERE tgrelid = 'public.organizations'::regclass AND NOT tgisinternal;

-- 0f. Who may execute create_booking.
SELECT p.oid::regprocedure AS fn,
       array_agg(r.rolname) FILTER (WHERE has_function_privilege(r.oid, p.oid, 'EXECUTE')) AS can_execute
FROM pg_proc p CROSS JOIN pg_roles r
WHERE p.proname = 'create_booking' AND r.rolname IN ('anon', 'authenticated', 'service_role')
GROUP BY 1;

-- ══ STEP 1 — the fix (one transaction; aborts as a whole on any error) ══
BEGIN;

-- Safety check for 1.4: no other table's policy may read calendar_blocks / vacation_blocks.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM pg_policies
  WHERE schemaname = 'public' AND tablename NOT IN ('calendar_blocks', 'vacation_blocks')
    AND (coalesce(qual, '') ~* '(calendar_blocks|vacation_blocks)'
         OR coalesce(with_check, '') ~* '(calendar_blocks|vacation_blocks)');
  IF n > 0 THEN
    RAISE EXCEPTION 'abort: % policies read calendar_blocks/vacation_blocks; see step 0b', n;
  END IF;
END $$;

-- 1.1 Billing fields are server-managed.
CREATE OR REPLACE FUNCTION public.guard_org_billing_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- Requests through the public API carry role anon/authenticated. Service role and the
  -- SQL Editor (no JWT) pass through.
  IF coalesce(auth.role(), '') NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.stripe_customer_id IS NOT NULL
       OR NEW.stripe_subscription_id IS NOT NULL
       OR NEW.current_period_end IS NOT NULL
       OR coalesce(NEW.cancel_at_period_end, false)
       OR coalesce(NEW.sub_status, 'trialing') <> 'trialing'
       OR coalesce(NEW.plan_id, 'starter') <> 'starter'
       OR (NEW.trial_ends_at IS NOT NULL AND NEW.trial_ends_at > now() + interval '15 days')
    THEN
      RAISE EXCEPTION 'billing fields are managed by the server' USING ERRCODE = '42501';
    END IF;
  ELSIF NEW.sub_status             IS DISTINCT FROM OLD.sub_status
     OR NEW.plan_id                IS DISTINCT FROM OLD.plan_id
     OR NEW.trial_ends_at          IS DISTINCT FROM OLD.trial_ends_at
     OR NEW.stripe_customer_id     IS DISTINCT FROM OLD.stripe_customer_id
     OR NEW.stripe_subscription_id IS DISTINCT FROM OLD.stripe_subscription_id
     OR NEW.current_period_end     IS DISTINCT FROM OLD.current_period_end
     OR NEW.cancel_at_period_end   IS DISTINCT FROM OLD.cancel_at_period_end
  THEN
    RAISE EXCEPTION 'billing fields are managed by the server' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_org_billing_fields ON public.organizations;
CREATE TRIGGER guard_org_billing_fields
  BEFORE INSERT OR UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.guard_org_billing_fields();

-- 1.2 bookings: public reads go, one anon INSERT policy stays.
DO $$
DECLARE r record; keeper text;
BEGIN
  -- SELECT policies open to anon/public that are not scoped to the owner (incl. anon_select_recent_bookings).
  FOR r IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'bookings' AND permissive = 'PERMISSIVE'
      AND cmd = 'SELECT' AND (roles && ARRAY['anon', 'public']::name[])
      AND coalesce(qual, '') !~* 'auth\.uid\(\)'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.bookings', r.policyname);
    RAISE NOTICE 'bookings: dropped SELECT policy %', r.policyname;
  END LOOP;

  -- Duplicate INSERT policies open to anon/public: keep anyone_can_insert_booking if present, else the first.
  SELECT policyname INTO keeper FROM pg_policies
  WHERE schemaname = 'public' AND tablename = 'bookings' AND permissive = 'PERMISSIVE'
    AND cmd = 'INSERT' AND (roles && ARRAY['anon', 'public']::name[])
  ORDER BY (policyname = 'anyone_can_insert_booking') DESC, policyname
  LIMIT 1;
  IF keeper IS NULL THEN
    RAISE EXCEPTION 'abort: no anon INSERT policy on bookings found; the booking page needs one (see step 0c)';
  END IF;
  FOR r IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'bookings' AND permissive = 'PERMISSIVE'
      AND cmd = 'INSERT' AND (roles && ARRAY['anon', 'public']::name[]) AND policyname <> keeper
  LOOP
    EXECUTE format('DROP POLICY %I ON public.bookings', r.policyname);
    RAISE NOTICE 'bookings: dropped duplicate INSERT policy % (kept %)', r.policyname, keeper;
  END LOOP;
END $$;

-- 1.3 sms_consent: only the server writes (service role bypasses RLS). Owner SELECT policies stay.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'sms_consent' AND permissive = 'PERMISSIVE' AND cmd <> 'SELECT'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.sms_consent', r.policyname);
    RAISE NOTICE 'sms_consent: dropped policy %', r.policyname;
  END LOOP;
END $$;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.sms_consent FROM anon;

-- 1.4 Booking page reads blocks without free-text fields (columns it selects and filters on,
--     plus those the owner policies reference).
REVOKE SELECT ON public.calendar_blocks FROM anon;
GRANT  SELECT (id, org_id, staff_id, start_time, end_time, type) ON public.calendar_blocks TO anon;
REVOKE SELECT ON public.vacation_blocks FROM anon;
GRANT  SELECT (id, org_id, staff_id, date_from, date_to) ON public.vacation_blocks TO anon;

-- 1.5 create_booking: server only (skipped if the function does not exist).
DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
           WHERE n.nspname = 'public' AND p.proname = 'create_booking'
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    RAISE NOTICE 'revoked execute on %', f;
  END LOOP;
END $$;

COMMIT;

-- ══ STEP 2 — verify ══
-- 2a. Expected: one row.
SELECT tgname FROM pg_trigger WHERE tgrelid = 'public.organizations'::regclass AND tgname = 'guard_org_billing_fields';
-- 2b. Expected: bookings has exactly one anon/public INSERT policy and no anon/public SELECT policy
--     without auth.uid(); sms_consent has only SELECT policies.
SELECT tablename, policyname, roles, cmd, qual FROM pg_policies
WHERE schemaname = 'public' AND tablename IN ('bookings', 'sms_consent') ORDER BY 1, 4, 2;
-- 2c. Expected: false, true, false, true.
SELECT has_column_privilege('anon', 'public.calendar_blocks', 'reason', 'SELECT')     AS anon_reads_reason,
       has_column_privilege('anon', 'public.calendar_blocks', 'start_time', 'SELECT') AS anon_reads_block_start,
       has_column_privilege('anon', 'public.vacation_blocks', 'note', 'SELECT')       AS anon_reads_note,
       has_column_privilege('anon', 'public.vacation_blocks', 'date_from', 'SELECT')  AS anon_reads_vac_from;
-- 2d. As anon: these must NOT error (booking page path). Expected: numbers, bookings_visible 0.
BEGIN;
SET LOCAL ROLE anon;
SELECT (SELECT count(*) FROM (SELECT staff_id, start_time, end_time, type FROM public.calendar_blocks) x) AS blocks,
       (SELECT count(*) FROM (SELECT date_from, date_to FROM public.vacation_blocks) x)               AS vacations,
       (SELECT count(*) FROM public.staff_schedule)                                                  AS schedule,
       (SELECT count(*) FROM public.bookings)                                                        AS bookings_visible;
ROLLBACK;
-- 2e. Manual: /salon/<slug> -> pick master and date -> slots and blocked times show; one test booking
--     succeeds and the owner email arrives. Dashboard: edit the salon name -> saves.
--     Owner browser console: (await supabase.from('organizations').update({ sub_status: 'active' }).eq('id','<org>')).error -> 42501.

-- ══ ROLLBACK (only if booking, onboarding or the dashboard breaks) ══
-- BEGIN;
-- DROP TRIGGER IF EXISTS guard_org_billing_fields ON public.organizations;
-- DROP FUNCTION IF EXISTS public.guard_org_billing_fields();
-- GRANT SELECT ON public.calendar_blocks, public.vacation_blocks TO anon;
-- GRANT EXECUTE ON FUNCTION public.create_booking TO authenticated;
-- -- Dropped policies: re-create from the step 0a output you saved (names and expressions are there).
-- COMMIT;
