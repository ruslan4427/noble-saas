# Hair guard (prod bug 2026-12-26)

**Bug.** First real check on prod: a photo of a bald man + "give me a haircut" → the model drew hair where none
grows. The "honest limits" (no added length or density, keep the hairline) were only in the prompt and relied on
the client's self-description; the model ignored them.

**Fix (PR fix/ai-looks-hair-analysis).** A haircut can only remove hair, so the server now reads the original.
1. **Pre-analysis** (`hair-analysis.ts`, Gemini text model, JSON schema): coverage per zone (top, crown, temples,
   sides, back: none / thin / normal / not visible), hairline (normal / receding / bald), length on top and sides,
   texture, beard yes/no. Hair, scalp and beard only; memory only; not stored or logged (privacy.md).
2. **Feasibility** (`feasibility()`): bare top + a cut that needs hair on top → `not_feasible`: no generation,
   the try is refunded, the client is sent to styles that work. Thin top / receding / no beard → `partial`:
   generated with hard limits, result says "kept as it is". Example cards are filtered by the analysis
   (no curtains/mullet/quiff on a bare or thin top); two new cards for a bare top: clean shaved head,
   shaved head + beard line-up (beard style only if there is a beard).
3. **Prompt**: the zone map goes in as hard limits ("bare scalp on: top, crown… keep exactly as bare; do not add
   hair coverage anywhere; keep the hairline; do not add facial hair"). On a thin/receding/bare top the
   thick-hair reference image (path A) is left out; the cut card describes the shape.
4. **Post-check**: one comparison call (original vs result: added coverage / lower hairline / new beard) plus the
   zone analysis of the result (a bare top or crown that gained hair). Fails → not shown, try refunded, one
   stricter retry if time allows (route has 60 s), then an honest message. The side view gets the same check.
5. A new `/api/ai-looks/analyze` route lets the UI show an honest note in the hair step and prefill texture/length
   before any try is spent. The generate route always runs its own analysis.

## Spike (synthetic people only; `spike/hair-guard.ts`, runs the real app code)
Faces: bald top, strongly receding, thinning top, short buzz. Wishes: "stylish modern haircut with volume" (words)
and a thick-hair reference (path A).

| Run | Result |
|---|---|
| Baseline (old prompt) | Bug reproduced: bald top got stubble/hair (analysis top none→thin, hairline bald→receding). |
| Guard v1 (zone-by-zone post-check) | Bald 2/2 blocked as not feasible (no generation, $0). Receding 2/2 and buzz 2/2 shown, no added hair. Thin top 0/2 shown: 4 attempts rejected; with the reference one was clearly made thicker (correct), the words ones looked fine (false rejection on borderline temples). **0 shown results with added hair.** |
| Calibration | The comparison alone missed the stubble on the bald top; the zone analysis alone was noisy on temples. Final rule = comparison OR bare top/crown gained hair (temples left to the comparison); reference dropped on thin/receding/bare tops. Checked on the bald baseline pair: caught. |
| Stopped | Gemini answered **HTTP 402 "prepayment credits are depleted"** before the final rule could be re-run end to end. |

Spent $0.87 of the $1.50 limit (incl. $0.08 for the two new card illustrations).

## Re-run with the final rule (2026-12-26, new key: project noble-saas-feedback)
Models checked on the new key: `gemini-nano-banana-3` and `gemini-3.1-flash-lite` are listed and answer
(`gemini-2.5-flash-lite` is not used anywhere). Spent $0.30 of the $0.50 limit.

| Case | Result (final rule) | Person's look at the image |
|---|---|---|
| bald · words, bald · thick reference | not feasible, no generation, try refunded | — |
| receding · words | shown | hairline and temples unchanged |
| receding · thick reference (reference dropped) | shown | hairline unchanged |
| thin · words | attempt 1 rejected (top + temples filled), attempt 2 shown | 1: hair really added; 2: still thin, same hairline |
| thin · thick reference (reference dropped) | shown on attempt 1 | same hairline, slightly smoother styling |
| buzz · words | shown | unchanged coverage |
| buzz · thick reference | provider timeout at 38 s (in the app: try refunded) | — |

**Shown results with added hair: 0.** Rejections in this run: 1, and it was real.
Calibration of the final rule on the saved images from both runs, with a person's labels: 5 of 5 labelled pairs
agree (2 fine thin-top results now pass: these were v1's false rejections; 3 with added hair are caught,
including the stubble on the bald top). 2 pairs labelled "unclear" by the person are rejected (strict side).
**False rejections on the thin top: 0 of 4 known-good images** (v1 rejected all of them).
Dropping the thick-hair reference on a thin or receding top worked: both reference cases passed on the first try.
Open: one image timeout in 8 generations; small sample (4 synthetic people), re-check on real use.
