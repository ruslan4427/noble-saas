-- Rate limits + OTP attempt counter + user lookup by email (2026-12-24).
-- Safe to run before or after the release: the app falls back to the old behaviour while
-- these functions are missing. Run in Supabase SQL Editor. Nothing here deletes user data.

-- ══ STEP 0 — read-only ══
-- 0a. Names are free (expected: 0 rows).
SELECT 'table' AS kind, tablename AS name FROM pg_tables WHERE schemaname = 'public' AND tablename = 'rate_limits'
UNION ALL
SELECT 'function', proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND proname IN ('rate_limit_hit', 'otp_register_failure', 'auth_user_id_by_email');
-- 0b. email_otps columns (expected: no "attempts" yet).
SELECT column_name, data_type FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'email_otps' ORDER BY ordinal_position;

-- ══ STEP 1 — the change (one transaction) ══
BEGIN;

-- 1.1 Counters. Keys are hashes made by the server (no raw IP/email/phone).
CREATE TABLE IF NOT EXISTS public.rate_limits (
  key          text        PRIMARY KEY,
  window_start timestamptz NOT NULL DEFAULT now(),
  count        integer     NOT NULL DEFAULT 0
);
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;   -- no policies: server only
REVOKE ALL ON public.rate_limits FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.rate_limit_hit(p_key text, p_limit int, p_window_seconds int)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_count int;
BEGIN
  INSERT INTO rate_limits AS r (key, window_start, count) VALUES (p_key, now(), 1)
  ON CONFLICT (key) DO UPDATE SET
    count        = CASE WHEN r.window_start < now() - make_interval(secs => p_window_seconds) THEN 1 ELSE r.count + 1 END,
    window_start = CASE WHEN r.window_start < now() - make_interval(secs => p_window_seconds) THEN now() ELSE r.window_start END
  RETURNING count INTO v_count;

  -- Occasional cleanup of old windows (about 1 call in 100).
  IF random() < 0.01 THEN
    DELETE FROM rate_limits WHERE window_start < now() - interval '2 days';
  END IF;

  RETURN v_count <= p_limit;
END;
$$;
REVOKE ALL ON FUNCTION public.rate_limit_hit(text, int, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rate_limit_hit(text, int, int) TO service_role;

-- 1.2 OTP attempts: the code is deleted after p_max wrong guesses.
ALTER TABLE public.email_otps ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.otp_register_failure(p_email text, p_max int DEFAULT 5)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_attempts int;
BEGIN
  UPDATE email_otps SET attempts = attempts + 1 WHERE email = p_email
  RETURNING attempts INTO v_attempts;
  IF v_attempts IS NULL OR v_attempts >= p_max THEN
    DELETE FROM email_otps WHERE email = p_email;
    RETURN 0;
  END IF;
  RETURN p_max - v_attempts;
END;
$$;
REVOKE ALL ON FUNCTION public.otp_register_failure(text, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.otp_register_failure(text, int) TO service_role;

-- 1.3 User id by email (replaces listing all users in signup / reset / verify).
CREATE OR REPLACE FUNCTION public.auth_user_id_by_email(p_email text)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT id FROM auth.users WHERE lower(email) = lower(p_email) LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.auth_user_id_by_email(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auth_user_id_by_email(text) TO service_role;

COMMIT;

-- ══ STEP 2 — verify ══
-- 2a. Expected: true, true, true, false (4th call over a limit of 3).
SELECT public.rate_limit_hit('selftest', 3, 60), public.rate_limit_hit('selftest', 3, 60),
       public.rate_limit_hit('selftest', 3, 60), public.rate_limit_hit('selftest', 3, 60);
DELETE FROM public.rate_limits WHERE key = 'selftest';
-- 2b. Expected: false, false, false (anon/authenticated cannot call them).
SELECT has_function_privilege('anon', 'public.rate_limit_hit(text,int,int)', 'EXECUTE'),
       has_function_privilege('authenticated', 'public.auth_user_id_by_email(text)', 'EXECUTE'),
       has_function_privilege('anon', 'public.otp_register_failure(text,int)', 'EXECUTE');
-- 2c. Manual: sign up with a test email, type a wrong code -> "4 attempts left"; right code -> verified.

-- ══ ROLLBACK ══
-- BEGIN;
-- DROP FUNCTION IF EXISTS public.rate_limit_hit(text, int, int);
-- DROP FUNCTION IF EXISTS public.otp_register_failure(text, int);
-- DROP FUNCTION IF EXISTS public.auth_user_id_by_email(text);
-- DROP TABLE IF EXISTS public.rate_limits;
-- ALTER TABLE public.email_otps DROP COLUMN IF EXISTS attempts;
-- COMMIT;
-- (The app keeps working without them: limits fail open, OTP falls back to one guess.)
