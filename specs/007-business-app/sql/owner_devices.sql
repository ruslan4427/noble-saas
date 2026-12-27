-- Spec 007 · push devices of salon owners (Noble Booking Business app). Not run by the agent: Ruslan runs it by
-- hand in the Supabase SQL Editor, steps 0 → 1 → 2. One new table; no existing data changes. Safe before or after
-- the code: /api/owner/devices answers 404 and no owner push is sent until this has run.

-- ══ STEP 0 — read-only (expected: 0 rows) ══
SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename = 'owner_devices';

-- ══ STEP 1 — the change ══
BEGIN;
CREATE TABLE IF NOT EXISTS public.owner_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  expo_push_token text NOT NULL UNIQUE,
  platform text NOT NULL CHECK (platform IN ('ios', 'android')),
  push_new boolean NOT NULL DEFAULT true,
  push_cancel boolean NOT NULL DEFAULT true,
  push_move boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS owner_devices_org_idx ON public.owner_devices (org_id);
-- Server only (service role). No policies: the anon and authenticated roles can neither read nor write.
ALTER TABLE public.owner_devices ENABLE ROW LEVEL SECURITY;
COMMIT;

-- ══ STEP 2 — check (expected: rls_on = true, policies = 0) ══
SELECT c.relrowsecurity AS rls_on,
       (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'owner_devices') AS policies
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relname = 'owner_devices';

-- Rollback (only if decided): DROP TABLE IF EXISTS public.owner_devices;
