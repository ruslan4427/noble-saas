# Spec 003 · Plan (architecture, model, cost, risks)

## Model choice
Prices are from the vendors' official pages, **checked 2026-12-25**. Latency and face
preservation are **not yet measured**: the spike (tasks.md, stage 0) measures them on the same
set of photos. "Input" covers our ~1024px photo and a short prompt.

| | OpenAI gpt-image-2.6 (medium) | Google Nano Banana 3 (`gemini-nano-banana-3`) | Google Nano Banana Pro (`gemini-3-pro-image`) | BFL FLUX 3.1 Image Fast |
|---|---|---|---|---|
| Output price / image | $0.034 (1024×1536) · $0.043 (1024²) | $0.0336 (1K) | $0.134 (1K/2K) | $0.015 (1K); promo $0.01125 "until 31 Dec" |
| Input price | image $8 / 1M tokens; the model reads images at high fidelity → est. +$0.005–0.015 | $1.50 / 1M tokens → est. +$0.002–0.004 | $2 / 1M tokens, ~$0.0011 per input image | in the image price |
| **Est. total / image** | **≈ $0.04–0.05** | **≈ $0.035–0.04** | ≈ $0.135 | ≈ $0.015 |
| Trains on our data | No by default (API) | No (paid tier) | No (paid tier) | **Yes: the API terms allow training on inputs and outputs** |
| Retention | Abuse logs up to 30 days; **ZDR available** for `/images/edits` (needs OpenAI approval; CSAM-flagged inputs are kept even with ZDR) | Logged "for a limited period" for abuse detection; the period is not stated in the terms; no ZDR stated | same as left | Not stated |
| Face preservation | Docs: edits "can help preserve details like a person's face… can still change" | to be measured | to be measured (usually best) | to be measured |
| Latency | Docs: complex prompts "up to 2 minutes"; JPEG faster than PNG | to be measured | to be measured | to be measured |

Sources (2026-12-25): developers.openai.com/api/docs/pricing; …/guides/image-generation (cost and
latency table); …/guides/your-data; aistudio.google.com/docs/pricing; aistudio.google.com/docs/terms
(effective 2026-03-23); bfl.ai/pricing; bfl.ai/legal/flux-api-service-terms (revised 2026-08-04).
Gemini 2.5 Flash Image is deprecated (shutdown 2027-03-15), so it is not considered.

**Decision (Ruslan, 25.12): Gemini `gemini-nano-banana-3`, paid tier only.** Interactions API
(`POST /v1beta/interactions`, header `Api-Revision: 2026-05-20`); up to 14 reference images per call,
so path A fits; SynthID watermark on every output. Interpreter: `gemini-3.1-flash-lite`
($0.25 / $1.50 per 1M tokens in/out, paid tier, 2026-12-25), so well under $0.01 per call.
The paid tier gives no training and limited abuse logs, but there is **no stated zero retention and no stated log
period**. That is a question for the lawyer. **Fallback:** OpenAI gpt-image-2.6 medium (ZDR possible after approval).
_(Earlier recommendation, kept for the record: OpenAI with ZDR, for the strongest privacy story.)_
**Excluded:** BFL FLUX (training on inputs); Nano Banana Pro (3–4× the price, keep as a quality fallback only).
**Decide after the spike:** 20 photos from adult volunteers who consent (team and friends;
deleted after the test) × 6 presets × 2 models. Score: same person? (yes/no by 2 people),
hair matches the preset (1–5), latency p50/p95, cost from the invoice.
If OpenAI does not approve ZDR, go back to the table and decide again.

## Cost
Assumptions per active salon per month (to be replaced by pilot data): 200 bookings;
400 visitors reach step 1; 10% open AI = 40; an average of 2 generations each (max 3) = 80;
+ interpreter calls for paths A/B (≈$0.001–0.01 each, to measure; references add input-image tokens);
+15% failed or repeated calls → **≈ 92 images × $0.045 ≈ $4.1/month**.

| Scenario | Images/month | Cost/month | Share of $15 |
|---|---|---|---|
| Quiet salon | 30 | $1.35 | 9% |
| Expected | 92 | $4.1 | 27% |
| P2 cap | 150 | $6.75 | 45% |
| No cap, viral salon | 1,000 | $45 | 300% |

With Gemini (≈$0.036 per image incl. input) the numbers are about 20% lower: expected ≈ $3.3, cap ≈ $5.4.
Stripe fees (~$0.74 on $15) come on top. **Decision (25.12): in the $15 plan at launch** as a killer
feature. Expected cost ≈ 22% of revenue per active salon, ≤36% at the cap. It is acceptable while there are
few salons, and the **global cap of $50/month** + kill switch bound the total. Pro/add-on is decided
later from real usage.
**Abuse ceiling:** a global daily budget switch (env `AI_DAILY_BUDGET_USD`, default $10). When
today's estimated spend reaches it, the entry point is hidden everywhere until 00:00 UTC, and
Ruslan gets an alert in the existing admin channel. The vendor account also gets a hard monthly limit in its console.

## Architecture
```
Client (SalonClient → new <AiLookSheet>)
  1 POST /api/ai-looks/session   {org_slug, consents[3]}       → {session_token} (signed, 2h)
  2 POST /api/ai-looks/generate  {session_token, preset, text?, photo(jpeg ≤1.5MB)}
        {+ answers Q1–Q6, mode: A|B|C, card_id | text | references[1–3] (≤1 MB each, memory only)}
        A/B: interpreter call (small text/vision model) → cut card JSON (B: shown for confirmation first,
             via POST /api/ai-looks/interpret, does not count as a try)
        checks: AI_LOOKS_ENABLED + global monthly budget + org AI on + active subscription + salon quota; rate limits; size/type; text block-list
        → achievable-length rule + prompt template (prompt.md, deterministic, no LLM call) → vendor edit call → result → bucket ai-drafts/{session}/{id}.jpg
        → {draft_id, url (signed, 10 min), left}
  3 Booking is created exactly as today (POST /api/bookings, unchanged) → {id}
  4 POST /api/ai-looks/attach    {session_token, draft_id, booking_id, share_consent:true}
        checks: draft belongs to session; booking.org = session.org; booking created ≤15 min ago
        → copy to ai-looks/{org}/{booking}.jpg, row ai_looks, delete the session's drafts
Dashboard: GET /api/ai-looks/{booking_id} (owner only) → signed URL 10 min; DELETE same path.
Cron (existing GitHub Actions → /api/cron, daily): delete drafts >24h; looks with visit date
+30d < today; looks of cancelled bookings; expired sessions.
```
- Vendor keys only on the server (`GEMINI_API_KEY`, paid-tier project, in Vercel env **later, with a separate yes**). For the spike: local `.env.local` only;
  Ruslan adds them at stage 2.
- Requests with the photo are never logged. Logs keep only `org_id`, the session hash, the preset, timings, cost, and the outcome code.
- Vercel: the request body limit is about 4.5 MB, so the browser resizes to ≤1024px JPEG (~200–400 KB).
  Generation can take up to 2 min, so the route sets `maxDuration`. **Check the Vercel plan limit**
  (unknown here). If it is too short, v1.1 switches to a job + polling.
- Bot protection: an invisible challenge (Cloudflare Turnstile, free) before step 1 → **a new key, later, needs "yes"**.
  Until then: rate limits + session token + budget switch.

### Data (Supabase; SQL file in 3 steps 0→1→2 as in earlier specs; run by Ruslan)
- `organizations`: `ai_looks_enabled bool default false`, `ai_terms_accepted_at timestamptz`.
- `ai_sessions(id uuid pk, org_id, created_at, expires_at, ip_hash, consent_version)`. Server only.
- `ai_consents(id, session_id, org_id, version, accepted_at, ip_hash, kind 'process'|'share')`. No image. Server only.
- `ai_looks(id, org_id, booking_id unique, storage_path, preset, cut_card jsonb, barber_helpful bool, created_at, delete_after date)`.
  `cut_card` = the self-described answers + computed cut (prompt.md); no image analysis.
  RLS: `select/delete` only where `org_id` belongs to `auth.uid()` (same pattern as `owners_manage_bookings`);
  insert only by the service role.
- `ai_usage(org_id, month, generations int)`. Monthly quota; server only.
- Storage: buckets `ai-drafts` and `ai-looks`, **private**, no public URLs; access only through
  server-signed URLs (10 min) after the ownership check. Rate limits reuse `rate_limit_hit()`.
  Keys: `ai:s:{session}` 3/2h, `ai:ip:{hash}` 6/day, `ai:org:{id}` quota, `ai:all` per-minute ceiling 30.

### Integration with the frozen booking flow
**The frozen functions do not change** (`toDateStr, toMinutes, toTimeStr, isSlotBlocked, buildSlots,
isValidPhone, DATES_14, expandBookedSlots`), and neither does `POST /api/bookings`. Touch points, all additive:
1. `SalonClient.tsx`, service step: the entry card + `<AiLookSheet>` (new component, own state).
2. `SalonClient.tsx`: new state `aiLook {sessionToken, draftId, url} | null`; a chip on the service and confirm steps.
3. `SalonClient.tsx`, done screen: if `aiLook` is set, call `/api/ai-looks/attach` with the returned
   booking `id` (on mount, ignore errors; the booking is already made). **This reads the id of the
   booking response in the submit handler: one line to keep the id in state. It needs Ruslan's
   separate "yes" because it is inside the booking submit.** Without it, the attach cannot work.
4. Dashboard booking views: thumbnail + modal (read-only).

### Dashboard
Settings card "AI looks" (toggle, owner terms checkbox, usage this month / cap); booking thumbnail in
`RecentBookings`, the calendar booking sheet, and the bookings DataTable (≥1024). Components from the design system
(Card, Switch, Modal, Chip); no new tokens.

## Risks
| Risk | Effect | Mitigation |
|---|---|---|
| BIPA / privacy claim | High: statutory damages per person | Lawyer before launch; consent; no storage of originals; ZDR; short retention; pilot only in 1–3 salons; launch gated by the lawyer's OK |
| Bots burning money | Medium | Session token, rate limits, quota, daily budget switch, vendor hard limit, Turnstile later |
| Face changes → "that's not me" | Medium: hurts trust | Spike picks the model; disclaimer; "Start over"; failed attempts don't count |
| Minors | Medium | 18+ attestation; vendor filters; lawyer question |
| Vendor changes price or terms | Medium | Thin vendor adapter (one file); prices in config; re-check terms quarterly |
| Serverless timeout | Low/Medium | maxDuration; JPEG; job + polling in v1.1 |
| Owner downloads or shares images | Low | Owner terms; signed URLs; no download button |
| Booking flow regression | Low | No change to booking logic; attach after success; e2e on 390 and 1440 |
