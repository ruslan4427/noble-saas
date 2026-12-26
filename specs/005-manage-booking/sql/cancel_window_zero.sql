-- Spec 005 change (2026-12-26): clients can cancel or move a booking any time until the visit starts.
-- Default "client changes" window becomes 0 hours (was 2). Not run by the agent: Ruslan runs it by hand
-- in the Supabase SQL Editor, in order 0 → 1 → 2. Safe before or after the code release: the code
-- already treats NULL as 0. Salons that picked another value (1, 3, 6, …) keep it.

-- ══ STEP 0 — read-only: how many salons are on the old default (2) and how many on other values ══
SELECT cancel_window_hours, count(*) AS salons FROM public.organizations GROUP BY 1 ORDER BY 1;

-- ══ STEP 1 — the change ══
BEGIN;
ALTER TABLE public.organizations ALTER COLUMN cancel_window_hours SET DEFAULT 0;
UPDATE public.organizations SET cancel_window_hours = 0 WHERE cancel_window_hours = 2;
COMMIT;

-- ══ STEP 2 — check (expected: column_default = 0, salons_on_2 = 0) ══
SELECT column_default FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'organizations' AND column_name = 'cancel_window_hours';
SELECT count(*) AS salons_on_2 FROM public.organizations WHERE cancel_window_hours = 2;

-- Rollback (only if needed): ALTER TABLE public.organizations ALTER COLUMN cancel_window_hours SET DEFAULT 2;
-- (the UPDATE is not reversible automatically; STEP 0 output shows which counts were there before)
