-- Spec 008 (a): which channel / campaign brought each new salon. 2026-12-30.
-- The browser keeps utm_* / ref in localStorage (src/lib/attribution.ts) -> /api/auth/signup stores it in
-- auth user_metadata.attribution -> this trigger copies it into org_signup_attribution when the salon
-- (organizations row) is created, from the web onboarding or the business app alike.
-- Why a separate table and not columns on organizations: organizations is readable by anon (public booking
-- page, see public_read_pii.sql), so columns there would expose every salon's marketing source.
-- Safe before or after the code: the trigger never blocks an organizations insert. No user data is deleted.
-- Run in Supabase SQL Editor: STEP 0 -> STEP 1 -> STEP 2.

-- ══ STEP 0 — read-only ══
-- 0a. Names are free (expected: 0 rows).
SELECT 'table' AS kind, tablename AS name FROM pg_tables WHERE schemaname = 'public' AND tablename = 'org_signup_attribution'
UNION ALL SELECT 'view', viewname FROM pg_views WHERE schemaname = 'public' AND viewname = 'signups_by_source'
UNION ALL SELECT 'function', proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND proname = 'copy_signup_attribution';
-- 0b. Old PR #1 draft (organizations_attribution.sql) applied? Expected: 0 rows. If rows: tell the agent, do not continue.
SELECT column_name FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'organizations' AND column_name IN ('signup_source', 'utm');

-- ══ STEP 1 — the change (one transaction) ══
BEGIN;

CREATE TABLE IF NOT EXISTS public.org_signup_attribution (
  org_id        uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  signup_source text,          -- utm_source, or 'ref' when only ?ref= was present
  utm_source    text,
  utm_medium    text,
  utm_campaign  text,          -- release card id for Instagram posts (spec 008 b)
  utm_content   text,
  utm_term      text,
  ref           text,
  landing_path  text,
  captured_at   timestamptz,   -- when the visitor landed with the params
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS org_signup_attribution_source_idx ON public.org_signup_attribution (signup_source, utm_campaign);
ALTER TABLE public.org_signup_attribution ENABLE ROW LEVEL SECURITY;  -- no policies: server / SQL editor only
REVOKE ALL ON public.org_signup_attribution FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.copy_signup_attribution()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE a jsonb;
BEGIN
  SELECT u.raw_user_meta_data -> 'attribution' INTO a FROM auth.users u WHERE u.id = NEW.owner_id;
  IF a IS NULL OR jsonb_typeof(a) <> 'object' THEN RETURN NEW; END IF;
  INSERT INTO public.org_signup_attribution
    (org_id, signup_source, utm_source, utm_medium, utm_campaign, utm_content, utm_term, ref, landing_path, captured_at)
  VALUES (
    NEW.id,
    left(COALESCE(a->>'utm_source', CASE WHEN a ? 'ref' THEN 'ref' END), 200),
    left(a->>'utm_source', 200), left(a->>'utm_medium', 200), left(a->>'utm_campaign', 200),
    left(a->>'utm_content', 200), left(a->>'utm_term', 200), left(a->>'ref', 200), left(a->>'landing_path', 200),
    CASE WHEN (a->>'captured_at') ~ '^\d{4}-\d{2}-\d{2}T' THEN (a->>'captured_at')::timestamptz END
  )
  ON CONFLICT (org_id) DO NOTHING;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;  -- attribution is best effort: never block creating a salon
END;
$$;
REVOKE ALL ON FUNCTION public.copy_signup_attribution() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS org_copy_signup_attribution ON public.organizations;
CREATE TRIGGER org_copy_signup_attribution
  AFTER INSERT ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.copy_signup_attribution();

-- Report: sign-ups by source / campaign per week. security_invoker: the caller's rights apply,
-- so anon/authenticated see nothing; read it in the SQL editor or with the service role.
CREATE OR REPLACE VIEW public.signups_by_source WITH (security_invoker = true) AS
SELECT
  date_trunc('week', o.created_at)::date            AS week,
  COALESCE(a.signup_source, '(direct/unknown)')    AS source,
  COALESCE(a.utm_campaign, '-')                    AS campaign,
  count(*)                                         AS signups,
  count(*) FILTER (WHERE o.sub_status = 'active')  AS paying
FROM public.organizations o
LEFT JOIN public.org_signup_attribution a ON a.org_id = o.id
GROUP BY 1, 2, 3;
REVOKE ALL ON public.signups_by_source FROM anon, authenticated;

COMMIT;

-- ══ STEP 2 — verify (read-only) ══
SELECT tgname FROM pg_trigger WHERE tgrelid = 'public.organizations'::regclass AND tgname = 'org_copy_signup_attribution';  -- 1 row
SELECT relrowsecurity FROM pg_class WHERE oid = 'public.org_signup_attribution'::regclass;                                 -- true
SELECT grantee, privilege_type FROM information_schema.role_table_grants
WHERE table_schema = 'public' AND table_name IN ('org_signup_attribution', 'signups_by_source')
  AND grantee IN ('anon', 'authenticated');                                                                                 -- 0 rows
SELECT * FROM public.signups_by_source ORDER BY week DESC, signups DESC LIMIT 20;
-- End-to-end (after the code is live): open https://www.noblelink.app/?utm_source=test&utm_campaign=sql-check,
-- sign up a test salon, then: SELECT * FROM org_signup_attribution ORDER BY created_at DESC LIMIT 1;

-- ══ ROLLBACK (only if needed) ══
-- BEGIN;
-- DROP VIEW IF EXISTS public.signups_by_source;
-- DROP TRIGGER IF EXISTS org_copy_signup_attribution ON public.organizations;
-- DROP FUNCTION IF EXISTS public.copy_signup_attribution();
-- DROP TABLE IF EXISTS public.org_signup_attribution;
-- COMMIT;
