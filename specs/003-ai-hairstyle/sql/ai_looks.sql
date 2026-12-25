-- Spec 003, PR 1: AI hairstyle consultant: tables, owner terms, private buckets.
-- Not run by the agent. Ruslan runs it by hand in the Supabase SQL Editor, in order 0 → 1 → 2.
-- Safe before or after any code release: the feature is off unless AI_LOOKS_ENABLED=true AND the
-- owner turned it on and accepted the owner terms. Nothing here changes or deletes existing data.
--
-- Data rules (privacy.md): the client's original photo and reference photos are NEVER stored.
-- Drafts (not attached) live ≤24h in bucket ai-drafts; an attached look lives in ai-looks until
-- delete_after (visit date + 30 days) or until the booking is cancelled. Everything except
-- owner reads/deletes of their own looks goes through the server (service role).

-- ══ STEP 0 — read-only. Run first, keep and send the output. ══
-- 0a. Names are free (expected: 0 rows).
SELECT 'table' AS kind, tablename AS name FROM pg_tables
WHERE schemaname = 'public' AND tablename IN ('ai_sessions', 'ai_consents', 'ai_looks', 'ai_usage')
UNION ALL
SELECT 'column', column_name FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'organizations'
  AND column_name IN ('ai_looks_enabled', 'ai_terms_version', 'ai_terms_accepted_at')
UNION ALL
SELECT 'bucket', id FROM storage.buckets WHERE id IN ('ai-drafts', 'ai-looks');
-- 0b. Key types we reference (expected: uuid for both).
SELECT table_name, column_name, data_type FROM information_schema.columns
WHERE table_schema = 'public' AND column_name = 'id' AND table_name IN ('organizations', 'bookings');

-- ══ STEP 1 — the change (one transaction) ══
BEGIN;

-- 1.1 Owner switch + accepted owner terms (version and time). Owners can update their own org row
--     (owners_manage_own_org), but the server only treats the feature as on when BOTH
--     ai_looks_enabled = true AND ai_terms_accepted_at IS NOT NULL with the current terms version.
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS ai_looks_enabled     boolean     NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ai_terms_version     text,
  ADD COLUMN IF NOT EXISTS ai_terms_accepted_at timestamptz;

-- 1.2 Anonymous client sessions (no names, no photos). Server only.
CREATE TABLE IF NOT EXISTS public.ai_sessions (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          uuid        NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  device_hash     text        NOT NULL,           -- hash of a random device cookie (server-salted)
  ip_hash         text        NOT NULL,           -- server-salted hash, never the raw IP
  tries_used      integer     NOT NULL DEFAULT 0 CHECK (tries_used BETWEEN 0 AND 3),
  consent_version text        NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  expires_at      timestamptz NOT NULL DEFAULT now() + interval '2 hours'
);
CREATE INDEX IF NOT EXISTS ai_sessions_expires_idx ON public.ai_sessions (expires_at);

-- 1.3 Consent records (proof of consent, no image). Kept 3 years. Server only.
CREATE TABLE IF NOT EXISTS public.ai_consents (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id  uuid        REFERENCES public.ai_sessions(id) ON DELETE SET NULL,
  org_id      uuid        NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  kind        text        NOT NULL CHECK (kind IN ('process', 'share')),
  version     text        NOT NULL,
  ip_hash     text        NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_consents_accepted_idx ON public.ai_consents (accepted_at);

-- 1.4 Attached looks (one per booking). Owner can read and delete their own; insert = server only.
CREATE TABLE IF NOT EXISTS public.ai_looks (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id         uuid        NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  booking_id     uuid        NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE CASCADE,
  storage_path   text        NOT NULL,          -- ai-looks/{org_id}/{booking_id}.jpg
  path_kind      text        NOT NULL CHECK (path_kind IN ('reference', 'words', 'examples')),
  cut_card       jsonb       NOT NULL,          -- barber terms + self-described answers; no image analysis
  barber_helpful boolean,
  created_at     timestamptz NOT NULL DEFAULT now(),
  delete_after   date        NOT NULL           -- visit date + 30 days
);
CREATE INDEX IF NOT EXISTS ai_looks_delete_after_idx ON public.ai_looks (delete_after);

-- 1.5 Monthly usage per salon (cap) and for Noble overall (org_id NULL row is not used; the
--     global budget is summed). Server only.
CREATE TABLE IF NOT EXISTS public.ai_usage (
  org_id      uuid    NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  month       date    NOT NULL,                 -- first day of the month (UTC)
  generations integer NOT NULL DEFAULT 0,
  cost_cents  numeric(10,3) NOT NULL DEFAULT 0, -- estimated
  PRIMARY KEY (org_id, month)
);

-- 1.6 RLS. Server-only tables: RLS on, no policies, privileges revoked.
ALTER TABLE public.ai_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_looks    ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_sessions, public.ai_consents, public.ai_usage FROM anon, authenticated;
REVOKE ALL ON public.ai_looks FROM anon;
REVOKE INSERT, UPDATE ON public.ai_looks FROM authenticated;
GRANT SELECT, DELETE ON public.ai_looks TO authenticated;

DROP POLICY IF EXISTS "owners_read_ai_looks" ON public.ai_looks;
CREATE POLICY "owners_read_ai_looks" ON public.ai_looks FOR SELECT TO authenticated
  USING (org_id IN (SELECT id FROM public.organizations WHERE owner_id = auth.uid()));
DROP POLICY IF EXISTS "owners_delete_ai_looks" ON public.ai_looks;
CREATE POLICY "owners_delete_ai_looks" ON public.ai_looks FOR DELETE TO authenticated
  USING (org_id IN (SELECT id FROM public.organizations WHERE owner_id = auth.uid()));

-- 1.7 Private buckets. No storage policies: only the service role can read or write, and the
--     server hands out 10-minute signed URLs after checking ownership.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('ai-drafts', 'ai-drafts', false, 2097152, ARRAY['image/jpeg']),
       ('ai-looks',  'ai-looks',  false, 2097152, ARRAY['image/jpeg'])
ON CONFLICT (id) DO NOTHING;

COMMIT;

-- ══ STEP 2 — verify (read-only) ══
SELECT tablename, rowsecurity FROM pg_tables
WHERE schemaname = 'public' AND tablename IN ('ai_sessions', 'ai_consents', 'ai_looks', 'ai_usage') ORDER BY 1;
SELECT policyname, cmd, roles FROM pg_policies WHERE schemaname = 'public' AND tablename = 'ai_looks' ORDER BY 1;
SELECT has_table_privilege('anon', 'public.ai_looks', 'SELECT') AS anon_can_read_looks,      -- expected false
       has_table_privilege('anon', 'public.ai_sessions', 'SELECT') AS anon_can_read_sessions; -- expected false
SELECT id, public FROM storage.buckets WHERE id IN ('ai-drafts', 'ai-looks');               -- expected public = false

-- ══ ROLLBACK (only if needed; deletes the AI data, not bookings) ══
-- BEGIN;
-- DROP TABLE IF EXISTS public.ai_looks, public.ai_usage, public.ai_consents, public.ai_sessions;
-- ALTER TABLE public.organizations DROP COLUMN IF EXISTS ai_looks_enabled,
--   DROP COLUMN IF EXISTS ai_terms_version, DROP COLUMN IF EXISTS ai_terms_accepted_at;
-- -- Buckets: empty them in the Storage UI first, then: DELETE FROM storage.buckets WHERE id IN ('ai-drafts','ai-looks');
-- COMMIT;
