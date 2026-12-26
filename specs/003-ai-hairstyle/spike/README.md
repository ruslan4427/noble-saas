# Spec 003 · stage 0 spike harness (local only)

This is not app code: nothing in `src/` imports it, and it is never deployed. It runs Node 20+ with no dependencies.

```
cd specs/003-ai-hairstyle/spike
node spike.mjs dry              # prompts + cut cards for cases.json; no key, no calls
node spike.mjs faces 6          # synthetic portraits (people who don't exist) → photos/synthetic/
node spike.mjs refs             # 2 haircut references of OTHER fictional people (path A leak test)
cp cases.example.json cases.json  # then edit the cases
node spike.mjs run              # all cases → out/<time>/report.html (score by hand)
node spike.mjs run a1 b2        # only some cases
```
- **Key:** `GEMINI_API_KEY` is read from `~/noble-saas/.env.local` (git-ignored) and never printed.
  See `../gemini-key.md`. Use a **paid-tier** project only.
- **Models:** `SPIKE_IMAGE_MODEL` (default `gemini-nano-banana-3`; also tried `gemini-3.1-flash-image`, `gemini-3-pro-image`) and
  `SPIKE_TEXT_MODEL` (default `gemini-3.1-flash-lite`). Note: `GET /v1beta/models` is paged; nano-banana-3 is not on the first page.
  The API is the Interactions API with `Api-Revision: 2026-05-20`, as in the AI Studio docs on 2026-12-25.
- **Cost guard:** `SPIKE_MAX_CALLS` (default 40 per run) and `SPIKE_BUDGET_USD` (default 5) for the whole stage, kept in
  `out/ledger.json`. Actual cost is computed from `usage` in each response (input + image tokens + text/thinking tokens)
  with the paid-tier rates from aistudio.google.com/docs/pricing (25.12.2026).
- **Stage 0 result (25.12.2026, $2.78, 66 calls):** nano-banana-3 recommended (identity/skin/age kept, framing kept,
  ≈ $0.04–0.05 actual per image, p50 ≈ 9 s); flash-image as fallback (≈ $0.069, p50 ≈ 7 s); pro-image rejected
  (≈ $0.14, ~13 s, copies the reference's pose and framing on path A). Reference face leaked 0/9. Edits are conservative.
- **Data:** only synthetic faces or Ruslan's own photo. **No real clients.** `photos/` and `out/` are
  git-ignored; delete them after the spike. References for path A must be haircut photos used only for testing.
- **Scoring** (report.html): same person? · hair matches the card (1–5) · drift in skin tone, age or features ·
  for path A, did the reference face leak? Targets: leakage 0, drift ≈ 0, hair match ≥ 4 on average for each texture.
- The prompt template here mirrors `../prompt.md`. When the spike changes the template, update prompt.md too.
