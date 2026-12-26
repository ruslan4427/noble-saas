-- Spec 006 · client accounts for the Noble app (stage 1a). Not run by the agent: Ruslan runs it by hand in the
-- Supabase SQL Editor, steps 0 → 1 → 2. Adds new tables, one private bucket and one nullable column on bookings;
-- changes no existing data. Safe before or after the code: /api/client/* stays 404 until this has run AND
-- CLIENT_APP_ENABLED=true is set in Vercel (separate "yes").

-- ══ STEP 0 — read-only (expected: 0 rows) ══
SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  AND tablename IN ('client_accounts', 'client_devices', 'client_favorites', 'client_saved_looks');

-- ══ STEP 1 — the change ══
BEGIN;
-- One row per signed-in client; id = auth.users.id. Phone is the verified number (copied from auth.users at sign-in).
CREATE TABLE IF NOT EXISTS public.client_accounts (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  phone text NOT NULL UNIQUE CHECK (phone ~ '^\+1\d{10}$'),
  name text CHECK (name IS NULL OR char_length(name) <= 80),
  email text CHECK (email IS NULL OR char_length(email) <= 254),
  notify_sms_too boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.client_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.client_accounts(id) ON DELETE CASCADE,
  expo_push_token text NOT NULL UNIQUE,
  platform text NOT NULL CHECK (platform IN ('ios', 'android')),
  push_enabled boolean NOT NULL DEFAULT true,
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS client_devices_client_idx ON public.client_devices (client_id);

CREATE TABLE IF NOT EXISTS public.client_favorites (
  client_id uuid NOT NULL REFERENCES public.client_accounts(id) ON DELETE CASCADE,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  staff_id uuid REFERENCES public.staff(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE NULLS NOT DISTINCT (client_id, org_id, staff_id)
);

-- A copy the client chose to keep (private bucket client-looks, path <client_id>/<uuid>.jpg).
CREATE TABLE IF NOT EXISTS public.client_saved_looks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.client_accounts(id) ON DELETE CASCADE,
  storage_path text NOT NULL UNIQUE,
  label text CHECK (label IS NULL OR char_length(label) <= 60),
  consent_version text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Bookings made in the app remember the account (web bookings stay NULL and are matched by verified phone).
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS client_account_id uuid REFERENCES public.client_accounts(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS bookings_client_phone_created_idx ON public.bookings (client_phone, created_at DESC);

-- RLS on, no policies: the app talks only to /api/client/* (service role after the session check).
ALTER TABLE public.client_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_saved_looks ENABLE ROW LEVEL SECURITY;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('client-looks', 'client-looks', false, 1048576, ARRAY['image/jpeg'])
ON CONFLICT (id) DO NOTHING;
COMMIT;

-- ══ STEP 2 — check (expected: 4 tables with rls_on = true, 0 policies, bucket private) ══
SELECT relname, relrowsecurity AS rls_on FROM pg_class
WHERE relname IN ('client_accounts', 'client_devices', 'client_favorites', 'client_saved_looks');
SELECT count(*) AS policies FROM pg_policies WHERE tablename LIKE 'client\_%';
SELECT id, public FROM storage.buckets WHERE id = 'client-looks';
