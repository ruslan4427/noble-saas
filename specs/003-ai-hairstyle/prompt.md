# Spec 003 · Consultant prompt design

Basis: research.md. Goal: the image looks like **this person with a haircut a barber could really
do today**, and the barber gets the same idea in his own words.

## 0. Principles
- **Template-based, with one small "interpreter" step for paths A and B.** Path C (card) is fully
  deterministic. For B (words/vibe) and A (reference), a small text/vision model call turns the
  words or the reference **hair** into the same structured **cut card** (JSON, fixed schema) that a
  gallery card has. Then the same template builds the image prompt. The interpreter never sees the
  client's own photo and never describes faces. The cost is about a cent or less per call (to measure in
  the spike). A free-form "consultant chat" is still v2.
- **Self-description only.** We never infer texture, age, ethnicity, face shape or hairline from
  the photo. The client tells us, or the question is skipped.
- **Change the hair only.** Everything else in the photo stays as it is.
- **Honest about limits:** no added length, density or hairline. If the wish needs it, we say so
  and show what is achievable now.

## (a) Short questionnaire (after the photo, before the cards; 4 required + 2 optional; ~20 s)
| # | Question (EN / ES) | Options (EN / ES) | Used for |
|---|---|---|---|
| Q1 | Your hair is… / Tu cabello es… | Straight / Lacio · Wavy / Ondulado · Curly / Rizado · Coily (afro) / Afro (muy rizado) | `texture` |
| Q2 | How thick is it? / ¿Qué tan abundante es? | Thin / Fino · Medium / Medio · Thick / Grueso | `density` |
| Q3 | Length on top now? / ¿Largo arriba ahora? | Very short (<½") / Muy corto · About 1" / ~2.5 cm · 2–3" / 5–8 cm · 4"+ / 10 cm+ | `current_top_in` (0.3 / 1 / 2.5 / 4) |
| Q4 | Time to style each morning? / ¿Tiempo para peinarte cada mañana? | 0–1 min · ~5 min · 10+ min | `styling_min`; filters cards |
| Q5 (opt.) | Anything to keep in mind? / ¿Algo a tener en cuenta? (multi) | Work dress code / Código de vestimenta · Sport, helmet or swimming / Deporte, casco o natación · Thinning or receding / Entradas o poco cabello | `constraints` |
| Q6 (opt.) | Beard? / ¿Barba? | None / No · Keep as is / Igual · Trim / Recortar · Line-up / Perfilar | `beard` |
Then the **cards** are shown sorted by fit: cards that match texture, styling time and current length
come first, with a small "Fits your hair" label. Others are still selectable.
Free text "Anything else?" / "¿Algo más?" (≤200 chars) is optional.

## (b) From answers + card + text to a generation prompt

### Card definition (server config, one per gallery card)
```yaml
id: textured-crop-mid-fade
name: { en: "Textured crop + mid fade", es: "Crop texturizado + degradado medio" }
textures: [straight, wavy, curly]     # good fit
min_top_in: 1.0                       # needed length on top
target_top_in: 1.5
sides: { type: fade, height: mid, from_guard: "#2", to: skin }   # or taper / scissor
neckline: tapered
lineup: false
finish: "matte, natural texture, short textured fringe pointing forward"
styling_min: 2
upkeep_weeks: [2, 4]
```

### Achievable length
```
top_in = min(card.target_top_in, answers.current_top_in)   # a haircut can only remove length
if answers.current_top_in < card.min_top_in:
    achievable = false
    weeks_needed = ceil((card.min_top_in - current_top_in) / 0.5 * 4)  # ~½" a month (to confirm)
```
- `achievable = true` → generate the card as designed, with `top_in`.
- `achievable = false` → generate the **closest version at the current length**. Example: the
  crop becomes a short crop or a buzz with the same fade. The UI says: *"With your current length,
  this is what's possible today. For the full look, grow it about N more weeks. Your barber can plan it."*
- `density = thin` or `thinning` ticked → the prompt adds "keep the natural density and the
  hairline exactly as in the photo". We never generate fuller hair or a lower hairline. If the
  card relies on volume (quiff, flow), the UI adds a soft note: "Looks lighter on fine hair".

### Generation prompt template (sent with the photo to the image-edit model)
```
Edit this photo. Change ONLY the hairstyle{beard_clause}. This is a realistic barbershop preview.

Haircut: {card.name.en}.
- Top: about {top_in} inches long, {card.finish}.
- Sides and back: {sides_text}.            e.g. "mid skin fade, from a #2 (6 mm) down to skin"
- Neckline: {card.neckline}. {lineup_text} e.g. "Sharp natural line-up at the front hairline."
- Hair texture: keep the person's own {texture} {density} hair. Do not change curl pattern or colour.
{constraint_lines}                         e.g. "Keep the hairline and density exactly as in the photo."
{client_text_line}                         e.g. 'Client note (hair only): "a bit shorter on the sides"'

Keep exactly the same: face, facial features, expression, age, skin tone and texture, ethnicity,
eye colour, ears, glasses, clothing, background, lighting, camera angle, framing and image size.
Photorealistic, like a phone photo taken right after the haircut. Natural hair, real strands,
believable for this person's hair type and density.
```
`beard_clause`: "" or " and the beard". Beard lines only if Q6 is Trim or Line-up, e.g. "Beard:
short trim, clean cheek and neck lines".

### Client free text
Trimmed to 200 chars, control characters and links removed, block-list checked (sexual, violent,
hate, "make me look like [person]", "younger/older/thinner", "change face/skin/eyes"). If a blocked
term is found, the text is dropped and the client sees "We only change hair. Try describing the cut."
The text is passed in quotes, labelled "hair only", and comes **after** the fixed rules, so it can't
override them. Names of real people never reach the image prompt (the interpreter turns them into
hair terms or asks for a reference; names are stripped from `notes`).

## (b2) The three paths → one cut card
| Path | Input | Cut card comes from |
|---|---|---|
| C · don't know | card id (one of 10 for the texture) | Card config (deterministic) |
| B · words/vibe | text ≤300 chars + chips | Interpreter (text) → JSON schema below; shown to the client for confirmation before generating |
| A · reference | 1–3 reference images (+ optional text) | Interpreter (vision) reads **hair only** → JSON; the image model also gets the reference as a hair guide |

Cut card JSON schema (all paths):
```json
{"name": "Classic side part", "top_in": 2.0, "min_top_in": 1.5,
 "sides": {"type": "taper|fade|scissor|clipper", "height": "low|mid|high|null", "from_guard": "#3", "to": "skin|#0|#1|null"},
 "back": "tapered|block|rounded", "fringe": "forward|up|side|none", "part": "left|right|middle|none",
 "sideburns": "short|mid-ear|long|faded", "lineup": false, "finish": "matte, natural texture",
 "beard": "none|keep|trim|lineup", "notes": "short free text, hair only", "confidence": 0.0}
```

### Interpreter prompt (paths A and B; system message)
```
You convert a client's haircut wish into a barber's cut card (JSON, schema given).
Use US barber terms. Guards: #1=3mm(1/8"), #2=6mm(1/4"), #3≈10mm(3/8"), #4=13mm(1/2") … #8=25mm(1").
Describe HAIR ONLY: length on top in inches, sides/back, fade or taper and height, neckline, fringe,
part, sideburns, texture/finish, beard. Never describe or mention a face, skin, age, ethnicity,
body or identity. Never identify anyone in an image, and never output a person's name.
If the text names a person ("like [actor]"), describe that era's or that style's haircut in barber
terms only if it is a widely known style; otherwise ask for a reference photo (return confidence < 0.5).
Vibes map to cuts: "classic" → side part or taper with scissor-over-comb; "1930s" → short tapered
sides, longer slicked or side-parted top, clean neckline; "clean" → low taper or mid fade, short top.
Guards: write from_guard and to as "#0"…"#8" or "skin"; from_guard is the LONGER length (higher on the head),
"to" the shorter one at the bottom.
If the client's current hair is given: a relative wish ("a bit shorter at the back", "same on top") is clear,
so apply it to the current length and keep confidence >= 0.7. A wish for MORE length than the client has now is
also clear, NEVER a question: return the wished cut with confidence >= 0.7 and min_top_in = the length it
really needs (e.g. shoulder length ≈ 10). The app compares it with the current length, explains the wait and
shows the closest version possible today.
Do not ask about layering, finish or other details the barber decides in the chair.
Use confidence < 0.5 ONLY if the wish is not about hair, or names a person whose haircut is not a widely known style.
```
Stage 0 (25.12): the first version asked back on clear wishes (b2/b3/b4 differed between runs) and mixed guard
formats; the rules above fixed it in the spike (4/4). The app passes the current hair once InterpretInput has it.
Low confidence → the UI asks the one question back (no try is used) or suggests path C.

### Reference path rules (A)
- The image prompt names the inputs: "Image 1 is the client. Image 2 is a **haircut reference only**."
  Rule added at the top: *"Use image 2 ONLY for the haircut shape and length. Do NOT copy any face,
  skin, age, beard (unless asked), expression, clothing or background from image 2. The person must
  remain exactly the person in image 1."*
- The interpreter's cut card is also written into the prompt, so the hair is described in words too.
- Length check: `min_top_in` from the cut card vs. the client's Q3 length → same achievable-length
  rule as cards (§b). If not achievable: "Your hair is shorter than in the reference. Here's what
  we can do today. Grow about N weeks to match it."
- The reference image is kept in memory only, never stored or logged, and deleted after the request.
  No identification. Names typed by the client are not passed to the image model and not stored
  in the cut card (they are removed from `notes`).
- Leakage check: no automatic face comparison (biometric). The spike measures how often the result
  borrows the reference face (2 reviewers, 30 pairs); the target is 0. Clients see the result before attaching.

## (c) Negative instructions (always appended; also as `negative_prompt` if the model supports it)
```
Do not: change facial features or face shape; smooth or retouch skin; make the person younger,
older, thinner or more muscular; change skin tone, ethnicity or eye colour; add makeup, beauty
filter, glow or bokeh; add or remove glasses, piercings, tattoos or facial hair (unless the beard
line above says so); add hair density or lower the hairline; change the background, clothing,
pose or crop; add text, logos, watermarks or extra people; produce a cartoon, illustration or
studio-model look.
```
The spike checks these separately for each texture (research.md §4). If a model keeps drifting
skin tone or age, it fails, whatever the price.

## (d) What the barber gets: one chosen image + cut card
The client can attach only one result. The card also says which path was used ("From a reference" / "Described" / "Picked from examples"); the reference itself is never kept.
Built from the same fields, so the image and the text always agree. Shown in the booking next to
the thumbnail and copied into the booking note shown to the barber.
```
Client's look (AI preview)
Mid skin fade · #2 (6 mm) → skin · 1½" on top, textured, matte, fringe forward
Tapered neckline · no line-up · beard: keep
Client says: straight · medium · now ~1" on top · 0–1 min styling · works in an office
Note: "a bit shorter on the sides"
Check in person: cowlicks/crown, hairline, density. Guard sizes vary by clipper.
```
ES salons: the card stays in barber English terms (fade, taper, line-up are used as-is in US Spanish
barbershops; to confirm with pilot barbers), and the labels are in Spanish.

## (e) Honesty rules (UI copy, EN / ES)
- Always under the image: "AI preview to help you talk with your barber. Your real result depends
  on your hair." / "Vista previa con IA para hablar con tu barbero. El resultado real depende de tu cabello."
- Not achievable now: "With your current length this is what's possible today. For the full look,
  grow it about {N} weeks." / "Con tu largo actual, esto es lo posible hoy. Para el look completo,
  deja crecer unas {N} semanas."
- Fine hair + volume card: "This style looks lighter on fine hair." / "Este estilo se ve más ligero en cabello fino."
- We never promise ("you will look like this"), never rate the face, never say a style "suits your face".

## (f) Languages
UI EN + ES (both already exist on the salon page). The prompt to the model is always English
(best results). The cut card is in barber English terms with localised labels. The client's free text
is passed as written; the models we consider take Spanish input. The spike checks 10 ES notes.

## Data stored with the chosen look
`ai_looks.cut_card jsonb` = card id, the computed fields above and the answers Q1–Q6, plus the
cleaned client note. It contains no image analysis and no face data. It is deleted together with
the image (P4).
