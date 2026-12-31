-- Spec 008 A2 (option 2): own funnel events, no cookies. 2026-12-30.
-- landing_view / signup_start come from POST /api/events (allow-listed, rate-limited), signup_finish from
-- /api/auth/signup, trial_start from the trigger below when a salon (organizations row) is created.
-- `visitor` = sha256(salt + UTC day + IP + user agent), 32 hex: groups one person's events within one day only.
-- No names, emails, phones, raw IPs or user agents. Needs 202612301200_signup_attribution.sql first (it only
-- reads auth.users metadata, same as that file). Safe before or after the code: the API ignores a missing table,
-- and the trigger never blocks an organizations insert. No user data is deleted.
-- Run in Supabase SQL Editor: STEP 0 -> STEP 1 -> STEP 2.

-- ══ STEP 0 — read-only ══
-- Names are free (expected: 0 rows).
SELECT 'table' AS kind, tablename AS name FROM pg_tables WHERE schemaname = 'public' AND tablename = 'marketing_events'
UNION ALL SELECT 'view', viewname FROM pg_views WHERE schemaname = 'public' AND viewname = 'marketing_funnel'
UNION ALL SELECT 'function', proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND proname = 'record_trial_start_event';

-- ══ STEP 1 — the change (one transaction) ══
BEGIN;

CREATE TABLE IF NOT EXISTS public.marketing_events (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name         text NOT NULL CHECK (name IN ('landing_view', 'signup_start', 'signup_finish', 'trial_start')),
  path         text,
  visitor      text,           -- daily anonymous hash, NULL for trial_start
  org_id       uuid REFERENCES public.organizations(id) ON DELETE CASCADE,  -- trial_start only
  utm_source   text,
  utm_medium   text,
  utm_campaign text,
  utm_content  text,
  utm_term     text,
  ref          text,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS marketing_events_created_idx ON public.marketing_events (created_at);
CREATE INDEX IF NOT EXISTS marketing_events_campaign_idx ON public.marketing_events (utm_campaign, name);
ALTER TABLE public.marketing_events ENABLE ROW LEVEL SECURITY;  -- no policies: server / SQL editor only
REVOKE ALL ON public.marketing_events FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.record_trial_start_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE a jsonb;
BEGIN
  SELECT u.raw_user_meta_data -> 'attribution' INTO a FROM auth.users u WHERE u.id = NEW.owner_id;
  IF a IS NOT NULL AND jsonb_typeof(a) <> 'object' THEN a := NULL; END IF;
  INSERT INTO public.marketing_events (name, path, org_id, utm_source, utm_medium, utm_campaign, utm_content, utm_term, ref)
  VALUES ('trial_start', '/onboarding', NEW.id,
    left(a->>'utm_source', 200), left(a->>'utm_medium', 200), left(a->>'utm_campaign', 200),
    left(a->>'utm_content', 200), left(a->>'utm_term', 200), left(a->>'ref', 200));
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;  -- analytics is best effort: never block creating a salon
END;
$$;
REVOKE ALL ON FUNCTION public.record_trial_start_event() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS org_record_trial_start ON public.organizations;
CREATE TRIGGER org_record_trial_start
  AFTER INSERT ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.record_trial_start_event();

-- Funnel per day / source / campaign. security_invoker: anon/authenticated see nothing.
CREATE OR REPLACE VIEW public.marketing_funnel WITH (security_invoker = true) AS
SELECT
  date_trunc('day', created_at)::date                                AS day,
  COALESCE(utm_source, '(direct/unknown)')                           AS source,
  COALESCE(utm_campaign, '-')                                        AS campaign,
  count(DISTINCT visitor) FILTER (WHERE name = 'landing_view')       AS visitors,
  count(*) FILTER (WHERE name = 'landing_view')                      AS landing_views,
  count(*) FILTER (WHERE name = 'signup_start')                      AS signup_starts,
  count(*) FILTER (WHERE name = 'signup_finish')                     AS signup_finishes,
  count(*) FILTER (WHERE name = 'trial_start')                       AS trial_starts
FROM public.marketing_events
GROUP BY 1, 2, 3;
REVOKE ALL ON public.marketing_funnel FROM anon, authenticated;

COMMIT;

-- ══ STEP 2 — verify (read-only) ══
SELECT tgname FROM pg_trigger WHERE tgrelid = 'public.organizations'::regclass AND tgname = 'org_record_trial_start';  -- 1 row
SELECT relrowsecurity FROM pg_class WHERE oid = 'public.marketing_events'::regclass;                                   -- true
SELECT grantee, privilege_type FROM information_schema.role_table_grants
WHERE table_schema = 'public' AND table_name IN ('marketing_events', 'marketing_funnel')
  AND grantee IN ('anon', 'authenticated');                                                                             -- 0 rows
SELECT * FROM public.marketing_funnel ORDER BY day DESC LIMIT 20;
-- After the code is live: open https://www.noblelink.app/?utm_source=test&utm_campaign=sql-check, then
-- SELECT name, path, utm_source, utm_campaign, created_at FROM marketing_events ORDER BY id DESC LIMIT 5;

-- ══ ROLLBACK (only if needed) ══
-- BEGIN;
-- DROP VIEW IF EXISTS public.marketing_funnel;
-- DROP TRIGGER IF EXISTS org_record_trial_start ON public.organizations;
-- DROP FUNCTION IF EXISTS public.record_trial_start_event();
-- DROP TABLE IF EXISTS public.marketing_events;
-- COMMIT;
