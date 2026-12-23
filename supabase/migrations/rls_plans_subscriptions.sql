-- RLS for plans + subscriptions (2026-12-22, incident aide#69)
-- Run in Supabase SQL Editor: https://supabase.com/dashboard/project/ecszrloosntejjawlalv/sql
--
-- Supabase advisor "rls_disabled_in_public" (email 22.12, state 20.12).
-- secure_bookings.sql (16.12) already fixed email_otps + onboarding_progress; a read-only probe on
-- 22.12 confirms anon now sees 0 rows there and in bookings. The two public tables that no migration
-- in this repo covers are `plans` and `subscriptions`: they were created outside git (initial schema,
-- enums plan_id / sub_status / plan_intvl) and no code in src/ or public/ reads or writes them.
--   plans          3 rows: pricing catalog (Starter/Pro/Business, Stripe price ids). No personal data.
--   subscriptions  0 rows: Stripe subscription/customer ids per org. Empty today.
-- Without RLS anyone holding the public anon key can INSERT/UPDATE/DELETE these rows.

-- ══ STEP 0 — read-only check, run first and keep the output ══
-- Lists every public table with RLS off. Expected before the fix: plans and/or subscriptions.
-- If any OTHER table shows up, stop: it needs its own policies (do not just enable RLS on it).
SELECT c.relname AS table_name, c.relrowsecurity AS rls_enabled
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity
ORDER BY 1;

-- ══ STEP 1 — the fix (one transaction) ══
BEGIN;

-- plans: public read-only catalog. Writes only via service role (bypasses RLS).
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "public_read_plans" ON public.plans;
CREATE POLICY "public_read_plans"
  ON public.plans FOR SELECT
  TO anon, authenticated
  USING (true);
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.plans FROM anon, authenticated;

-- subscriptions: owner reads own org's rows; writes only via service role (Stripe webhook).
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "owners_read_own_subscriptions" ON public.subscriptions;
CREATE POLICY "owners_read_own_subscriptions"
  ON public.subscriptions FOR SELECT
  TO authenticated
  USING (org_id IN (SELECT id FROM public.organizations WHERE owner_id = auth.uid()));
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.subscriptions FROM anon, authenticated;

COMMIT;

-- ══ STEP 2 — verify: should return no rows. Then re-run Advisors → Security. ══
SELECT c.relname AS table_name
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity;

-- ══ ROLLBACK (only if something breaks) ══
-- ALTER TABLE public.plans DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE public.subscriptions DISABLE ROW LEVEL SECURITY;
