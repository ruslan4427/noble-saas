-- Close public read of organizations / staff (2026-12-22, follow-up to incident aide#69)
-- APPLIED 2026-12-24 (~16:33) in production: step 1a only (DROP POLICY x2). Step 1b (REVOKE ... FROM anon)
-- was deliberately NOT run, see the note at 1b. Verified after: anon REST organizations/staff -> 200, 0 rows;
-- calendar_blocks and services still readable; /salon/<slug> opens.
-- Run in Supabase SQL Editor: https://supabase.com/dashboard/project/ecszrloosntejjawlalv/sql
--
-- Problem: enable_rls.sql created
--   "public_read_org_by_slug"  ON organizations FOR SELECT TO anon, authenticated USING (true)
--   "public_read_active_staff" ON staff         FOR SELECT TO anon, authenticated USING (is_active = true)
-- and anon/authenticated keep the default Supabase table-level SELECT grant. Result: anyone with the
-- public anon key (and any signed-up user) reads every column of every row: owner_id, owner_name,
-- stripe_customer_id, stripe_subscription_id, sub_status, plan_id, trial_ends_at, current_period_end,
-- and staff email/phone.
--
-- Who actually needs public read:
--   /salon/[slug] (main booking page) reads via the service role on the server -> unaffected.
--   Owner screens (dashboard, billing, analytics, onboarding, TrialBanner, middleware, feedback)
--   always filter by owner_id = the signed-in user -> covered by owners_manage_own_org / owners_manage_staff.
--   public/barbershop.html (legacy static page, select('*') with the anon key) is deleted in the same branch.
--
-- Why dropping policies and not column-level grants: column grants are per role, not per row. Owners
-- are `authenticated` and need all columns of their own row (dashboard/billing select('*')), so
-- column grants cannot hide Stripe/owner fields from other signed-in users. Removing the public
-- policies closes rows for anon and for non-owner users.

-- ══ STEP 0 — read-only. Run first, keep the output. ══
-- 0a. All policies on organizations / staff. Expected: owners_manage_own_org, public_read_org_by_slug,
--     owners_manage_staff, public_read_active_staff. Any OTHER policy that grants SELECT to anon/
--     authenticated/public -> stop and send the output (it has to be dropped too).
SELECT tablename, policyname, cmd, roles, qual
FROM pg_policies WHERE schemaname = 'public' AND tablename IN ('organizations', 'staff')
ORDER BY 1, 2;

-- 0b. Views / functions that read organizations or staff with owner rights (would stay open).
--     Expected: no views. Functions: only those you know (e.g. create_booking).
SELECT 'view' AS kind, c.relname AS name
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('v', 'm')
  AND (pg_get_viewdef(c.oid) ILIKE '%organizations%' OR pg_get_viewdef(c.oid) ILIKE '%staff%')
UNION ALL
SELECT CASE WHEN p.prosecdef THEN 'function (definer)' ELSE 'function (invoker)' END, p.proname
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND (p.prosrc ILIKE '%organizations%' OR p.prosrc ILIKE '%staff%')
ORDER BY 1, 2;

-- 0c. Triggers on tables anon writes to (bookings, sms_consent). If a trigger function is
--     'invoker' AND reads organizations/staff (see 0b), the anon booking insert would break
--     after step 1 -> stop and send the output.
SELECT t.tgrelid::regclass AS table_name, t.tgname, p.proname,
       CASE WHEN p.prosecdef THEN 'definer' ELSE 'invoker' END AS security
FROM pg_trigger t JOIN pg_proc p ON p.oid = t.tgfoid
WHERE NOT t.tgisinternal AND t.tgrelid IN ('public.bookings'::regclass, 'public.sms_consent'::regclass);

-- 0d. Row counts anon can see today (numbers only).
--     Expected today: 5 and 5 (REST probe 22.12). Rolled back, changes nothing.
BEGIN;
SET LOCAL ROLE anon;
SELECT (SELECT count(*) FROM public.organizations) AS orgs_visible_to_anon,
       (SELECT count(*) FROM public.staff)         AS staff_visible_to_anon;
ROLLBACK;

-- ══ STEP 1 — the fix (one transaction) ══
BEGIN;

-- 1a. Public read policies go away. Owners keep full access to their own rows.
DROP POLICY IF EXISTS "public_read_org_by_slug"  ON public.organizations;
DROP POLICY IF EXISTS "public_read_active_staff" ON public.staff;

-- 1b. NOT APPLIED, do not run. Several policies granted TO public (anon included) on calendar_blocks,
--     staff_schedule, vacation_blocks, subscriptions, sms_consent, onboarding_progress evaluate a
--     subquery on organizations/staff. Postgres checks the caller's table privileges inside that
--     subquery, so revoking SELECT from anon turns every anon read of those tables into a
--     "permission denied" error (booking page breaks). Without the public policies, anon already
--     sees 0 rows of organizations/staff, which is the goal. Revisit only after those policies are
--     rewritten with `TO authenticated`.
-- REVOKE SELECT, INSERT, UPDATE, DELETE, TRUNCATE ON public.organizations FROM anon;
-- REVOKE SELECT, INSERT, UPDATE, DELETE, TRUNCATE ON public.staff         FROM anon;

COMMIT;

-- ══ STEP 2 — verify ══
-- 2a. Expected: no policy for anon/public with a permissive USING (true). Production also has
--     organizations.org_owner (ALL, {public}, owner_id = auth.uid()): a harmless duplicate of owners_manage_own_org.
SELECT tablename, policyname, roles FROM pg_policies
WHERE schemaname = 'public' AND tablename IN ('organizations', 'staff') ORDER BY 1, 2;
-- 2b. Expected: 0 and 0 (anon keeps the table grant, RLS returns no rows).
BEGIN;
SET LOCAL ROLE anon;
SELECT (SELECT count(*) FROM public.organizations) AS orgs_visible_to_anon,
       (SELECT count(*) FROM public.staff)         AS staff_visible_to_anon;
ROLLBACK;
-- 2c. From outside (anon key): GET /rest/v1/organizations -> 200 with 0 rows;
--     GET /rest/v1/staff -> 200 with 0 rows (anon keeps the grant; RLS filters everything).
--     Then open a salon page /salon/<slug> and make one test booking.

-- ══ ROLLBACK (only if booking or the dashboard breaks) ══
-- BEGIN;
-- CREATE POLICY "public_read_org_by_slug"  ON public.organizations FOR SELECT TO anon, authenticated USING (true);
-- CREATE POLICY "public_read_active_staff" ON public.staff FOR SELECT TO anon, authenticated USING (is_active = true);
-- COMMIT;
-- (rollback re-opens the leak; only as a stopgap while the cause is found)
