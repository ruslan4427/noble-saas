-- Read-only funnel aggregates for the noble-growth agent (their spec 007 §C1). 2026-12-31.
-- A dedicated Postgres role `growth_reader` that can do exactly one thing: call two SECURITY DEFINER functions in
-- schema growth_ro that return COUNTS per day/week x utm source/medium/campaign/content. No rows of
-- marketing_events, org_signup_attribution or organizations, no visitor hashes, no org ids, no names, emails, phones.
-- Not the service-role key, not PostgREST (growth_ro is not an exposed API schema): growth connects with its own
-- login through the Supabase pooler. The password is NOT in this file (see the last step).
-- Needs 202612301200_signup_attribution.sql and 202612301300_marketing_events.sql (both applied 2026-12-30).
-- Changes no existing table, policy or grant; deletes no data.
-- Run in Supabase SQL Editor: STEP 0 -> STEP 1 -> STEP 2 -> password file (outside git).

-- ══ STEP 0 — read-only ══
-- 0a. Names are free (expected: 0 rows).
SELECT 'role' AS kind, rolname AS name FROM pg_roles WHERE rolname = 'growth_reader'
UNION ALL SELECT 'schema', nspname FROM pg_namespace WHERE nspname = 'growth_ro';
-- 0b. Sources exist (expected: 3 rows: marketing_events, org_signup_attribution, organizations).
SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  AND tablename IN ('marketing_events', 'org_signup_attribution', 'organizations') ORDER BY 1;

-- ══ STEP 1 — the change (one transaction) ══
BEGIN;

-- Defaults of CREATE ROLE already are NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS.
-- NOLOGIN until the password step; member of no other role.
CREATE ROLE growth_reader NOLOGIN NOINHERIT CONNECTION LIMIT 3;
ALTER ROLE growth_reader SET default_transaction_read_only = on;
ALTER ROLE growth_reader SET statement_timeout = '10s';
ALTER ROLE growth_reader SET search_path = growth_ro;

CREATE SCHEMA growth_ro;
REVOKE ALL ON SCHEMA growth_ro FROM PUBLIC;
GRANT USAGE ON SCHEMA growth_ro TO growth_reader;

-- Funnel per UTC day x source x medium x campaign x content. Same counting as public.marketing_funnel, with the
-- medium/content split growth asked for. p_to is inclusive; at most 400 days per call (else 0 rows).
CREATE FUNCTION growth_ro.marketing_funnel(p_from date, p_to date)
RETURNS TABLE (day date, source text, medium text, campaign text, content text,
               visitors bigint, landing_views bigint, signup_starts bigint, signup_finishes bigint, trial_starts bigint)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT (e.created_at AT TIME ZONE 'UTC')::date,
         COALESCE(e.utm_source, '(direct/unknown)'), COALESCE(e.utm_medium, '-'),
         COALESCE(e.utm_campaign, '-'), COALESCE(e.utm_content, '-'),
         count(DISTINCT e.visitor) FILTER (WHERE e.name = 'landing_view'),
         count(*) FILTER (WHERE e.name = 'landing_view'),
         count(*) FILTER (WHERE e.name = 'signup_start'),
         count(*) FILTER (WHERE e.name = 'signup_finish'),
         count(*) FILTER (WHERE e.name = 'trial_start')
  FROM public.marketing_events e
  WHERE p_from IS NOT NULL AND p_to IS NOT NULL AND p_to >= p_from AND p_to - p_from <= 400
    AND e.created_at >= (p_from::timestamp AT TIME ZONE 'UTC')
    AND e.created_at <  ((p_to + 1)::timestamp AT TIME ZONE 'UTC')
  GROUP BY 1, 2, 3, 4, 5
  ORDER BY 1, 2, 3, 4, 5
$$;

-- New salons per ISO week (Monday, UTC) x attribution. Same as public.signups_by_source plus medium/content;
-- the demo salon noble-demo is left out. p_to inclusive, at most 400 days per call.
CREATE FUNCTION growth_ro.signups_by_source(p_from date, p_to date)
RETURNS TABLE (week date, source text, medium text, campaign text, content text, signups bigint, paying bigint)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT date_trunc('week', o.created_at AT TIME ZONE 'UTC')::date,
         COALESCE(a.signup_source, '(direct/unknown)'), COALESCE(a.utm_medium, '-'),
         COALESCE(a.utm_campaign, '-'), COALESCE(a.utm_content, '-'),
         count(*),
         count(*) FILTER (WHERE o.sub_status = 'active')
  FROM public.organizations o
  LEFT JOIN public.org_signup_attribution a ON a.org_id = o.id
  WHERE p_from IS NOT NULL AND p_to IS NOT NULL AND p_to >= p_from AND p_to - p_from <= 400
    AND o.created_at >= (p_from::timestamp AT TIME ZONE 'UTC')
    AND o.created_at <  ((p_to + 1)::timestamp AT TIME ZONE 'UTC')
    AND o.slug IS DISTINCT FROM 'noble-demo'
  GROUP BY 1, 2, 3, 4, 5
  ORDER BY 1, 2, 3, 4, 5
$$;

REVOKE ALL ON FUNCTION growth_ro.marketing_funnel(date, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION growth_ro.signups_by_source(date, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION growth_ro.marketing_funnel(date, date) TO growth_reader;
GRANT EXECUTE ON FUNCTION growth_ro.signups_by_source(date, date) TO growth_reader;

COMMIT;

-- ══ STEP 2 — verify (read-only) ══
-- 2a. Role: f f f f f (no super/createrole/createdb/bypassrls/login yet), limit 3, config has read_only + timeout.
SELECT rolsuper, rolcreaterole, rolcreatedb, rolbypassrls, rolcanlogin, rolconnlimit, rolconfig
FROM pg_roles WHERE rolname = 'growth_reader';
-- 2b. Member of no role (expected: 0).
SELECT count(*) AS memberships FROM pg_auth_members WHERE member = 'growth_reader'::regrole;
-- 2c. Can read or write no table or view in any schema (expected: 0 rows).
SELECT n.nspname, c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE c.relkind IN ('r', 'v', 'm', 'p', 'f')
  AND n.nspname NOT IN ('pg_catalog', 'information_schema')
  AND has_table_privilege('growth_reader', c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE');
-- 2d. SECURITY DEFINER functions growth_reader can run that anon cannot (expected: exactly the 2 growth_ro rows).
SELECT n.nspname, p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE p.prosecdef AND has_function_privilege('growth_reader', p.oid, 'EXECUTE')
  AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
  AND n.nspname NOT IN ('pg_catalog', 'information_schema');
-- 2e. anon / authenticated cannot use the schema or the functions (expected: f f f f).
SELECT has_schema_privilege('anon', 'growth_ro', 'USAGE') AS anon_schema,
       has_schema_privilege('authenticated', 'growth_ro', 'USAGE') AS auth_schema,
       has_function_privilege('anon', 'growth_ro.marketing_funnel(date, date)', 'EXECUTE') AS anon_funnel,
       has_function_privilege('authenticated', 'growth_ro.signups_by_source(date, date)', 'EXECUTE') AS auth_signups;
-- 2f. RLS still on for the sources (expected: 2 rows, true).
SELECT relname, relrowsecurity FROM pg_class
WHERE oid IN ('public.marketing_events'::regclass, 'public.org_signup_attribution'::regclass);
-- 2g. Output (counts only).
SELECT * FROM growth_ro.marketing_funnel(current_date - 14, current_date);
SELECT * FROM growth_ro.signups_by_source(current_date - 56, current_date);

-- ══ PASSWORD (outside git) ══
-- Run ~/.config/noble-growth/funnel-reader-password.sql (ALTER ROLE growth_reader WITH LOGIN PASSWORD ...).
-- Growth connects with GROWTH_FUNNEL_DB_URL from ~/.config/noble-growth/funnel-reader.env (session pooler, user
-- growth_reader.<project-ref>) and runs only:
--   SELECT * FROM growth_ro.marketing_funnel('2027-01-04', '2027-01-10');
--   SELECT * FROM growth_ro.signups_by_source('2026-12-28', '2027-01-10');

-- ══ ROLLBACK (only if needed) ══
-- BEGIN;
-- DROP SCHEMA IF EXISTS growth_ro CASCADE;   -- the two functions only
-- DROP ROLE IF EXISTS growth_reader;
-- COMMIT;
