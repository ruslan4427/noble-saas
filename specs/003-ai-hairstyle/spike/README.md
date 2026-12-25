# Spec 003 · stage 0 spike harness (local only)

This is not app code: nothing in `src/` imports it, and it is never deployed. It runs Node 20+ with no dependencies.

```
cd specs/003-ai-hairstyle/spike
node spike.mjs dry              # prompts + cut cards for cases.json; no key, no calls
node spike.mjs faces 6          # synthetic portraits (people who don't exist) → photos/synthetic/
cp cases.example.json cases.json  # then edit the cases
node spike.mjs run              # all cases → out/<time>/report.html (score by hand)
node spike.mjs run a1 b2        # only some cases
```
- **Key:** `GEMINI_API_KEY` is read from `~/noble-saas/.env.local` (git-ignored) and never printed.
  See `../gemini-key.md`. Use a **paid-tier** project only.
- **Models:** `SPIKE_IMAGE_MODEL` (default `gemini-nano-banana-3`) and `SPIKE_TEXT_MODEL` (default `gemini-3.1-flash-lite`).
  The API is the Interactions API with `Api-Revision: 2026-05-20`, as in the AI Studio docs on 2026-12-25.
- **Cost guard:** `SPIKE_MAX_CALLS` (default 40 per run). The cost estimate uses $0.0336 per 1K image.
- **Data:** only synthetic faces or Ruslan's own photo. **No real clients.** `photos/` and `out/` are
  git-ignored; delete them after the spike. References for path A must be haircut photos used only for testing.
- **Scoring** (report.html): same person? · hair matches the card (1–5) · drift in skin tone, age or features ·
  for path A, did the reference face leak? Targets: leakage 0, drift ≈ 0, hair match ≥ 4 on average for each texture.
- The prompt template here mirrors `../prompt.md`. When the spike changes the template, update prompt.md too.
