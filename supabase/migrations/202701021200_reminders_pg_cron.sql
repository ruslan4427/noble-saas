-- Reminders every minute from Supabase (pg_cron + pg_net) instead of GitHub Actions. 2027-01-02.
-- Why: .github/workflows/cron.yml is set to every 15 min, but GitHub ran it only every 3.5-11 h (25.12-02.01), so
-- reminders came 9-104 min before the visit or were skipped. pg_cron calls the same endpoint every minute, so a
-- reminder goes out 2 h before the visit, at most ~1 min late.
-- What it does: enables pg_cron and pg_net (Supabase-provided extensions), adds one cron job "noble-reminders" that
-- sends GET https://www.noblelink.app/api/cron/reminders with "Authorization: Bearer <CRON_SECRET>".
-- The secret is NOT in this file: it lives in Supabase Vault under the name noble_cron_secret, created by the
-- separate file ~/.config/noble-saas/cron-secret-vault.sql (outside git, same value as CRON_SECRET in Vercel).
-- Idempotent sending is in the endpoint: each booking is claimed (reminder_sent false -> true) before sending, so
-- overlapping runs (pg_cron + the GitHub backup) never send twice. Tests: src/app/api/cron/reminders/route.test.ts.
-- Changes no table, policy or data.
-- Run in Supabase SQL Editor: STEP 0 -> secret file -> STEP 1 -> STEP 2 (after 2-3 minutes).

-- ══ STEP 0 — read-only ══
-- 0a. Extensions available / installed (expected: pg_cron and pg_net listed; installed_version may be NULL).
SELECT name, default_version, installed_version FROM pg_available_extensions WHERE name IN ('pg_cron', 'pg_net') ORDER BY 1;
-- 0b. Vault secret not there yet (expected: 0 rows before the secret file, 1 row after it).
SELECT name, created_at FROM vault.secrets WHERE name = 'noble_cron_secret';
-- 0c. No job with this name yet (expected: 0 rows, or an error "relation cron.job does not exist" if pg_cron is off).
SELECT jobid, jobname, schedule, active FROM cron.job WHERE jobname = 'noble-reminders';

-- ══ SECRET — run ~/.config/noble-saas/cron-secret-vault.sql now (then 0b shows 1 row) ══

-- ══ STEP 1 — the change ══
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

SELECT cron.schedule(
  'noble-reminders',
  '* * * * *',
  $job$
  SELECT net.http_get(
    url := 'https://www.noblelink.app/api/cron/reminders',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'noble_cron_secret')
    ),
    timeout_milliseconds := 30000
  );
  $job$
);

-- ══ STEP 2 — check (wait 2-3 minutes) ══
-- 2a. Job is active (expected: 1 row, schedule "* * * * *", active true).
SELECT jobid, jobname, schedule, active FROM cron.job WHERE jobname = 'noble-reminders';
-- 2b. Recent runs succeeded (expected: status "succeeded", one per minute).
SELECT start_time, status, return_message FROM cron.job_run_details
WHERE jobid = (SELECT jobid FROM cron.job WHERE jobname = 'noble-reminders')
ORDER BY start_time DESC LIMIT 5;
-- 2c. The endpoint answered 200 (expected: status_code 200; 401 = the Vault value differs from CRON_SECRET in Vercel).
--     Only the status is selected: the body holds counts only, never names.
SELECT created, status_code, error_msg FROM net._http_response ORDER BY created DESC LIMIT 5;

-- Rollback (only if needed):
-- SELECT cron.unschedule('noble-reminders');
-- (the extensions and the Vault secret can stay; to remove the secret:
--  DELETE FROM vault.secrets WHERE name = 'noble_cron_secret';)
