-- Security hardening (2026-12-24, follow-up to the 24.12 review). Run AFTER public_read_pii.sql.
-- Run in Supabase SQL Editor. Each step is one transaction; nothing here deletes data.
--
-- 1. Billing fields on organizations (sub_status, plan_id, trial_ends_at, stripe_*,
--    current_period_end, cancel_at_period_end) may only be written by the server
--    (service role / SQL Editor), never by a signed-in owner through the public API.
-- 2. sms_consent: drop a policy that, as written in sms_consent.sql, applies to every role.
-- 3. calendar_blocks.reason / vacation_blocks.note: anon may read only the columns the
--    booking page needs.
-- 4. create_booking(): no longer called by the app; owner-callable SECURITY DEFINER without
--    a fixed search_path. Not executable by anon/authenticated any more.

-- ══ STEP 0 — read-only. Run first, keep the output. ══
-- 0a. Defaults of the billing columns (expected: sub_status 'trialing', plan_id 'starter',
--     trial_ends_at now()+14 days or NULL). If plan_id/sub_status defaults differ, adjust the
--     INSERT check in step 1 before running it.
SELECT column_name, column_default
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'organizations'
  AND column_name IN ('sub_status','plan_id','trial_ends_at','stripe_customer_id','stripe_subscription_id',
                      'current_period_end','cancel_at_period_end')
ORDER BY 1;
-- 0b. Existing triggers on organizations (a trigger that sets trial_ends_at on insert is fine).
SELECT tgname, pg_get_triggerdef(t.oid) FROM pg_trigger t
WHERE tgrelid = 'public.organizations'::regclass AND NOT tgisinternal;
-- 0c. Policies on sms_consent, calendar_blocks, vacation_blocks.
SELECT tablename, policyname, cmd, roles, qual, with_check FROM pg_policies
WHERE schemaname = 'public' AND tablename IN ('sms_consent','calendar_blocks','vacation_blocks')
ORDER BY 1, 2;
-- 0d. Who can execute create_booking.
SELECT p.oid::regprocedure, array_agg(r.rolname) FILTER (WHERE has_function_privilege(r.oid, p.oid, 'EXECUTE'))
FROM pg_proc p CROSS JOIN pg_roles r
WHERE p.proname = 'create_booking' AND r.rolname IN ('anon','authenticated','service_role')
GROUP BY 1;

-- ══ STEP 1 — the fix ══
BEGIN;

-- 1. Billing fields are server-managed.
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

-- 2. sms_consent: the server uses the service role (bypasses RLS) and needs no policy.
DROP POLICY IF EXISTS "service role manages sms consent" ON public.sms_consent;
DROP POLICY IF EXISTS "anyone_can_insert_sms_consent"    ON public.sms_consent;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.sms_consent FROM anon;

-- 3. Booking page reads blocks without free-text fields.
REVOKE SELECT ON public.calendar_blocks FROM anon;
GRANT  SELECT (id, org_id, staff_id, start_time, end_time, type) ON public.calendar_blocks TO anon;
REVOKE SELECT ON public.vacation_blocks FROM anon;
GRANT  SELECT (id, org_id, staff_id, date_from, date_to) ON public.vacation_blocks TO anon;

-- 4. create_booking: server-only.
REVOKE EXECUTE ON FUNCTION public.create_booking FROM PUBLIC, anon, authenticated;

COMMIT;

-- ══ STEP 2 — verify ══
-- 2a. Expected: one row, guard_org_billing_fields.
SELECT tgname FROM pg_trigger WHERE tgrelid = 'public.organizations'::regclass AND tgname = 'guard_org_billing_fields';
-- 2b. Expected: no policy on sms_consent that applies to anon/public with qual true.
SELECT policyname, roles, qual FROM pg_policies WHERE schemaname = 'public' AND tablename = 'sms_consent';
-- 2c. Expected: false, true.
SELECT has_column_privilege('anon', 'public.calendar_blocks', 'reason', 'SELECT')     AS anon_reads_reason,
       has_column_privilege('anon', 'public.calendar_blocks', 'start_time', 'SELECT') AS anon_reads_start;
-- 2d. Manual: as an owner in the dashboard, edit salon name -> saves. Open /salon/<slug>, pick a
--     master and a date -> slots and blocked times show; make one test booking.
--     Browser console as owner:
--       (await supabase.from('organizations').update({ sub_status: 'active' }).eq('id', '<org>')).error
--     -> error 42501.

-- ══ ROLLBACK (only if the dashboard, onboarding or booking breaks) ══
-- BEGIN;
-- DROP TRIGGER IF EXISTS guard_org_billing_fields ON public.organizations;
-- DROP FUNCTION IF EXISTS public.guard_org_billing_fields();
-- GRANT SELECT ON public.calendar_blocks, public.vacation_blocks TO anon;
-- GRANT EXECUTE ON FUNCTION public.create_booking TO authenticated;
-- COMMIT;
-- (The sms_consent policies are not restored: the server does not need them.)
