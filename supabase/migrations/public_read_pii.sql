-- Close public read of organizations / staff (2026-12-22, follow-up to incident aide#69)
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
--   public/barbershop.html (legacy static page) used select('*') with the anon key -> switched to the
--   public_salon() RPC below, which returns public fields only.
--
-- Why policies + RPC and not column-level grants: column grants are per role, not per row. Owners
-- are `authenticated` and need all columns of their own row (dashboard/billing select('*')), so
-- column grants cannot hide Stripe/owner fields from other signed-in users. Removing the public
-- policies closes rows for anon and for non-owner users; the RPC exposes an explicit allow-list.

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

-- 1b. Defense in depth: anon needs no direct access to these tables at all.
REVOKE SELECT, INSERT, UPDATE, DELETE, TRUNCATE ON public.organizations FROM anon;
REVOKE SELECT, INSERT, UPDATE, DELETE, TRUNCATE ON public.staff         FROM anon;

-- 1c. Public salon card: explicit allow-list of fields, active staff without contacts.
CREATE OR REPLACE FUNCTION public.public_salon(p_slug text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'org', jsonb_build_object(
      'id', o.id, 'name', o.name, 'slug', o.slug,
      'phone', o.phone, 'address', o.address, 'timezone', o.timezone,
      'instagram', o.instagram, 'facebook', o.facebook, 'tiktok', o.tiktok,
      'logo_url', o.logo_url),
    'staff', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'id', s.id, 'name', s.name, 'role', s.role, 'avatar_url', s.avatar_url)
             ORDER BY s.created_at)
      FROM public.staff s
      WHERE s.org_id = o.id AND s.is_active = true), '[]'::jsonb))
  FROM public.organizations o
  WHERE o.slug = p_slug
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.public_salon(text) FROM public;
GRANT EXECUTE ON FUNCTION public.public_salon(text) TO anon, authenticated;

COMMIT;

-- ══ STEP 2 — verify ══
-- 2a. Expected: only owners_manage_own_org and owners_manage_staff.
SELECT tablename, policyname, roles FROM pg_policies
WHERE schemaname = 'public' AND tablename IN ('organizations', 'staff') ORDER BY 1, 2;
-- 2b. Expected: false, false.
SELECT has_table_privilege('anon', 'public.organizations', 'SELECT') AS anon_orgs,
       has_table_privilege('anon', 'public.staff', 'SELECT')         AS anon_staff;
-- 2c. Expected: a jsonb with org (no owner/stripe fields) and staff (id, name, role, avatar_url).
--     Replace the slug with a real one.
-- SELECT public.public_salon('<slug>');
-- 2d. From outside (anon key): GET /rest/v1/organizations -> 401 permission denied;
--     GET /rest/v1/staff -> 401; POST /rest/v1/rpc/public_salon -> 200.
--     Then open a salon page /salon/<slug> and make one test booking.

-- ══ ROLLBACK (only if booking or the dashboard breaks) ══
-- BEGIN;
-- GRANT SELECT ON public.organizations, public.staff TO anon;
-- CREATE POLICY "public_read_org_by_slug"  ON public.organizations FOR SELECT TO anon, authenticated USING (true);
-- CREATE POLICY "public_read_active_staff" ON public.staff FOR SELECT TO anon, authenticated USING (is_active = true);
-- DROP FUNCTION IF EXISTS public.public_salon(text);
-- COMMIT;
-- (rollback re-opens the leak; only as a stopgap while the cause is found)
