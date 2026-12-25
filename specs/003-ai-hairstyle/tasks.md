# Spec 003 tasks

Nothing starts before Ruslan says "yes" to the spec. Gates marked **[yes]** need a separate
"yes" from Ruslan, passed on by the Office. Every PR follows the usual flow: branch from
`main`, then typecheck, lint, test, build, the Vercel preview and screenshots at 390 and 1440.
The frozen-function hash check must stay unchanged. Ruslan merges.

## Stage 0 · Decisions and spike (≈1–2 days)
- [x] Spec approved 25.12.2026 (decisions 9–13)
- [x] Local harness `spike/spike.mjs` (dry / faces / run, cost guard, report.html); `dry` works without a key
- [x] Key instructions for Ruslan: `gemini-key.md` (paid tier, prepay $20, spend cap, `.env.local`)
- [ ] Ruslan: Gemini key from a **paid-tier** project in `.env.local` (not in git, not in Vercel)
- [ ] Spike: synthetic faces (`faces 6`) + optionally Ruslan's own photo; no real clients. Cases for paths A/B/C × 4 textures.
  Measure face preservation, hair match, p50/p95 latency and actual cost. Delete all photos after the test
- [ ] The spike uses the real prompt.md template; score drift (skin tone, age, features) per texture, incl. coily hair
- [ ] Spike: path A face leakage (30 client/reference pairs, 2 reviewers, target 0) and length honesty; path B interpreter on 30 real phrasings (EN/ES, "1930s", "classic", sideburns)
- [ ] Validate research.md + the cut card with 3–5 barbers (pilot salons): wording, guard sizes, card list, ES terms
- [ ] Result: confirm Gemini (or switch to the OpenAI fallback) + update plan.md §Model and §Cost with measured latency and cost
- [ ] Delete `spike/photos` and `spike/out` after the spike

## Stage 1 · Legal (before turning it on for real salons; does not block development)
- [ ] **[yes]** Hire or ask an Illinois privacy lawyer (a cost) with privacy.md §Open questions
- [ ] Final consent text, `/legal/ai-photos` policy, owner terms, edits to `/legal/privacy` and `/legal/terms`
- [ ] Lawyer's written OK → the launch gate

## Stage 2 · Backend (PR A, ≈2 days)
- [ ] SQL `specs/003-ai-hairstyle/sql/ai_looks.sql` (steps 0→1→2): columns, tables, RLS, buckets. **[yes]** Ruslan runs it
- [ ] `src/lib/ai-looks/{vendor.ts, prompts.ts, quota.ts, session.ts}` with unit tests (prompt building, block-list, quota maths, token signing)
- [ ] Routes `/api/ai-looks/{session,generate,attach,[bookingId]}` with tests (401/403/404/413/429, quota, no photo in logs)
- [ ] Cron deletion in `/api/cron` + a test that the schedule deletes what it should
- [ ] Daily budget switch + alert
- [ ] **[yes]** Vendor key in Vercel env (Production + Preview), set by Ruslan

## Stage 3 · Client UI (PR B, ≈2–3 days)
- [ ] `AiLookSheet` component: consent → photo → style → generating → result → attach, all states from spec.md
- [ ] Browser resize to ≤1024px JPEG, EXIF stripped; `capture="user"` on phones
- [ ] Questionnaire Q1–Q6; mode picker A/B/C; "3 tries" notice + counter; reference upload (1–3) with the hair-only checkbox; B confirmation of the cut card
- [ ] Card library (P10): ~40 synthetic examples (10 per texture) + optional unisex 10; human review for realism, diversity, no look-alikes; card config with barber specs
- [ ] `src/lib/ai-looks/prompts.ts`: achievable length, template, negative block, cut card, free-text cleaning; unit tests for each card × texture × length
- [ ] Card illustrations (12; drawn or generated without real people), EN + ES copy
- [ ] Entry card on the service step; "Look attached" chip
- [ ] **[yes]** One line in the booking submit that keeps the returned booking `id` + attach call on the done screen (plan.md §Integration 3)
- [ ] Checks: frozen hash unchanged; the booking flow without AI is byte-identical at 390/1440; keyboard, focus, reduced motion, contrast

## Stage 4 · Dashboard and billing (PR C, ≈1–2 days)
- [ ] Settings "AI looks": toggle, owner terms, usage this month / cap
- [ ] Thumbnail + modal in RecentBookings, the calendar sheet and the DataTable; "Delete image"
- [ ] Gate: any active subscription (incl. trial) + salon cap + global monthly budget + kill switch `AI_LOOKS_ENABLED`
- [ ] Result screen: "Save to my phone" (download) separate from "Attach to my booking"

## Stage 5 · Pilot (2–4 weeks)
- [ ] **[yes]** Turn on for 1–3 salons (after the lawyer's OK)
- [ ] Weekly: the spec.md metrics, cost per attached booking, failed-attempt share, complaints
- [ ] Decide: general launch / change limits / stop

## Later (v1.1+)
Turnstile; job + polling for long generations; style linked to services; more presets by season;
Spanish quality pass; client deletion link in the confirmation SMS/email.
