# Spec 003: AI hairstyle consultant on the salon page

Status: **draft 2026-12-25, waiting for Ruslan's "yes"** · Class: L (ShipLoop) · No code until approved.
Related: `privacy.md` (legal and data, **needs a lawyer**), `plan.md` (architecture, model, cost),
`research.md` (how people choose a cut, how barbers consult, trends), `prompt.md` (questionnaire, prompt, cut card), `tasks.md`.

## Problem
Clients often book "a haircut" without knowing what they want, and the barber spends the start
of the visit working it out. The client cannot see how a style would look on them before the visit.

## Idea
An optional helper in the salon booking flow. The client uploads a photo of themselves
(desktop: upload; phone: upload or camera), picks a trend or describes what they want, and gets
1–2 images of themselves with that hairstyle. If they like one, they attach it to the booking,
and the barber sees it in the dashboard. It is **an idea to talk over with the barber, not a
promise of the result**.

## Ruslan's decisions (2026-12-25)
1. **Optional step** next to service selection: "Not sure what you want? Try it with AI".
   Anyone who skips it books exactly as today.
2. **Payment:** a free trial for the salon (a fixed number of generations), then Pro only.
   Each client gets a limit per session, plus rate limits.
3. **Photo:** the original is deleted right after generation and never stored. Only the
   **chosen** result is attached to the booking, with the client's consent, and the barber sees
   it in the dashboard. The result is deleted N days after the visit.
4. **No "face-shape advice" in v1** (BIPA risk: it is face-geometry analysis).

## Proposals (need Ruslan's "yes"; also listed at the end)
| # | Question | Proposal | Why |
|---|---|---|---|
| P1 | Limit per client | **3 generations per session** (1 image each), **6 per device/IP per day** | A good choice usually appears in 1–3 tries. Hard ceiling on cost per visitor. |
| P2 | Monthly cap per salon (Pro) | **150 generations/month**, then the entry point is hidden until the 1st | About $5–7 of cost (plan.md §Cost). Protects the margin against a viral salon. |
| P3 | Trial | **25 generations** once per salon (inside the existing 14-day trial) | Enough for the owner to test it and for about 8 clients. Costs about $1. |
| P4 | Keep the result | **30 days after the visit date**. Deleted at once if the booking is cancelled or the owner deletes it | Covers a repeat visit. Far below the BIPA maximum (3 years). Short = less risk. |
| P5 | How to pick a style | **v1: 4 quick questions (texture, density, current length, styling time; +2 optional) → a gallery of 12 cards sorted by fit → optional short text** (≤200 chars, moderated). Link to the salon's services in v2 | research.md: the barrier is communication, not ideas. Self-described hair gives the model what a barber sees, without biometrics. Cards have barber specs (guards, fade, inches), so the prompt is stable. |
| P8 | Cut card for the barber | Text in barber terms next to the image (e.g. "Mid skin fade · #2 (6 mm) → skin · 1½\" on top, textured") + the client's answers | Same fields make the image and the text, so they agree. Solves "just a trim" misunderstandings |
| P9 | Honest limits | Never add length, density or hairline. If a card needs more length than the client has, show the achievable version + "grow about N weeks" | Avoids disappointment and false promises |
| P6 | Generation model | **OpenAI gpt-image-2.6 (medium) with Zero Data Retention**. Fallback: Google Nano Banana 3 (paid tier). Final choice after a 1-day spike | plan.md §Model. BFL FLUX is excluded: its API terms allow training on inputs. |
| P7 | Pro price | Pro is in the code (`plan_id = 'pro'`) but not on `/pricing` (only $15). Options: Pro **$25/mo** = Starter + AI, or an AI add-on **$9/mo** | Ruslan's call. With the P2 cap, AI costs ≤ ~$7/mo per salon. |

## Users and flow
- **Client** (anonymous, on `/salon/[slug]`): optional AI step → books as usual.
- **Owner/barber** (dashboard): turns AI on/off for the salon, sees the attached image in the
  booking, can delete it, sees usage and limits.

### Entry point
On the **service step** (step 1), a quiet card above the list: "Not sure what you want? Try it
with AI →". It appears only if the salon has AI enabled, a valid plan (trial or Pro), quota left,
and the global budget switch is on. Otherwise there is no trace of it.

### Client flow (390px: full-screen sheet; desktop ≥1024: centred dialog 560px, header stays)
1. **Consent** (before any photo). A short plain-language text (see privacy.md §Consent text) with
   three checkboxes, all required: "I am 18 or older", "This is a photo of me",
   "I agree to Noble and [vendor] processing my photo to create this image, as described in the
   AI Photo Policy" (link). Button "Continue" is enabled only when all three are ticked.
   "Skip" returns to booking.
2. **Photo.** Desktop: drop zone + "Upload photo". Phone: "Take a photo" (front camera,
   `capture="user"`) and "Choose from library". Hints: face to the camera, good light, hair visible,
   no hat or sunglasses. The browser resizes to ≤1024px JPEG before upload (and strips EXIF).
3. **About your hair** (~20 s, prompt.md §a): texture, thickness, length on top now, styling time;
   optional: work/sport/thinning, beard. Self-description only, nothing is read from the photo.
4. **Style.** 12 cards (research.md §3; illustrations, **not photos of real people**), sorted by fit
   ("Fits your hair"), each with styling time and how often to visit. Optional text "Anything else?"
   (≤200 chars). Button "Show me".
5. **Generating.** Shows the photo with a calm progress line and "Usually 10–30 s" (real time to be
   measured in the spike). Cancel is allowed and still counts the attempt.
6. **Result.** Before/after side by side (phone: swipe), the disclaimer under the image:
   *"AI preview to help you talk with your barber. Your real result depends on your hair."*
   If the card needs more length than the client has, the image shows the achievable version and the
   text says "grow about N weeks for the full look" (prompt.md §b, §e). Below it, the cut card in barber terms.
   Actions: "Use this look", "Try another style (2 left)", "Start over".
7. **Attach.** "Use this look" asks once more: checkbox "Share this image with [Salon] for my
   appointment". The sheet closes, and the service step shows a chip "Look attached ✓ · Remove".
   The client books as usual. The look is attached only if the booking is created.

### States
| State | What the client sees |
|---|---|
| Uploading | Progress inside the button, ≤5 s |
| Generating | Progress line, "Usually 10–30 s", Cancel |
| No usable face / more than one face / blocked by safety | "We couldn't use this photo. Try a clear selfie of just you." No details about why. The attempt does **not** count |
| Timeout / vendor error | "Something went wrong. Try again." The attempt does **not** count |
| Session limit reached | "You've tried 3 looks. Pick one or book without it." Buttons keep working |
| Salon quota or budget exhausted | Entry point hidden. If it runs out mid-flow: "AI preview is resting for now. You can still book." |
| Offline | Standard error, booking unaffected |

### Barber side
- **Booking details** (list, calendar sheet, DataTable row): a thumbnail 64px with the label
  "Client's look", click → full image in a modal with the **cut card** (prompt.md §d: guards with mm,
  fade, inches on top, neckline, beard, the client's answers and note, "check in person: cowlicks, hairline, density"). Signed URL, 10 minutes.
  Below it: "AI preview, not a photo of the client's current hair" and "Delete image".
- **Settings → AI looks:** toggle on/off (default **off**, the owner turns it on and accepts the
  owner terms once), usage this month "42 / 150", trial left, link to the policy.
- **Booking notification email:** no image (no personal images in email). Only a line
  "Client attached a look, see it in the dashboard".

## Out of scope for v1
Face-shape advice; colour/dye; beard-only edits as a separate mode; video; storing originals;
client accounts or history; sharing to social media; style linked to services (v2);
Spanish UI for the AI step (v1 ships EN + ES copy only if translations are ready, otherwise EN).

## Success metrics (first 60 days on 1–3 pilot salons)
- **Adoption:** ≥10% of booking-page visitors who reach step 1 open the AI step.
- **Barber usefulness:** ≥70% of attached looks rated "helpful" by the barber (one tap in the booking).
- **Completion:** ≥50% of those who open it get at least one result.
- **Attach:** ≥30% of results are attached to a booking.
- **Conversion:** booking conversion of AI users ≥ non-users (no drop).
- **Cost:** ≤ $0.25 of AI cost per attached booking; zero budget-switch trips from abuse.
- **Owner value:** ≥2 of 3 pilot owners keep it on after the trial; at least one upgrade to Pro.
- **Safety:** zero privacy complaints; 100% of originals not stored (checked in logs and Storage).

## Risks (detail in plan.md §Risks)
BIPA class-action exposure (biggest); cost abuse by bots; disappointing results (face changes);
minors using it; vendor policy or price changes; serverless timeouts.
