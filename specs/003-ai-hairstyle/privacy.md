# Spec 003 · Privacy and legal

> **Needs review by a lawyer licensed in Illinois before launch.** This page is an engineering
> summary of the risks and of the controls we plan. It is not legal advice, and it does not claim
> that the feature complies with any law. Facts about the laws below are from general knowledge
> and must be confirmed by the lawyer.

## Why this matters
The first salons are in Chicago (Illinois). Illinois BIPA (740 ILCS 14) covers "biometric
identifiers", which include a scan of face geometry, and the information derived from them.
Plain photographs are excluded by the text of the law. Courts, however, have let claims go on
where software analysed faces in photos. A generative model that redraws hair around a face may
or may not count as a "scan of face geometry". **We do not know, and we design as if BIPA applies.**
BIPA gives individuals a private right of action with statutory damages per person, which is why
class actions about it are common. Other laws to check: Texas CUBI, Washington RCW 19.375,
California CCPA/CPRA (Noble may be below its thresholds; we follow its principles anyway),
FTC Act §5 (do what we say), COPPA (no under-13 use).

## Principles (what we commit to in code)
1. **Consent first.** Nothing is uploaded until the client ticks three boxes (18+, own photo,
   informed processing consent that names the vendor). The consent record is stored without the photo.
2. **No biometric processing of our own.** No face detection libraries, no landmarks, no embeddings,
   no face matching, no age or gender estimation by Noble. The only check is the vendor's own
   safety filter plus the client's self-attestation.
3. **The original is never stored.** It lives in server memory during one request and is passed to
   the vendor. No Storage, no DB, no logs (request bodies are not logged; log only sizes, timings,
   and hashed IDs).
4. **A vendor that does not train on our data**, under contract, with **Zero Data Retention**
   where available (plan.md §Model). BFL FLUX is excluded because its API terms allow training on inputs.
5. **Purpose limitation.** The image is used only to show the look and, if the client chooses,
   to show it to that salon for that booking. No marketing, no model training, no sale,
   no sharing with other salons.
6. **Short retention, automatic deletion** (schedule below), enforced by a cron job and checked by a test.
7. **Access only for the salon owner** of that booking (RLS + private bucket + 10-minute signed URLs).
8. **A public policy page** `/legal/ai-photos` with the retention schedule, before launch.

## Data inventory
| Data | Where | Kept for | Who can see |
|---|---|---|---|
| Original photo | Server memory only → vendor API | Duration of the request (vendor: per its terms; ZDR = not kept) | Nobody at Noble |
| Original photo, **only if the client shares the look** (addendum A4) | Private bucket `ai-looks`, `{org}/{booking}-original.jpg`, re-encoded in the browser and stripped of all JPEG metadata (EXIF/GPS) on the server | Same as the shared look: **30 days after the visit**, at once if cancelled, or when the owner deletes the look (one button removes all files) | Owner of that salon (10-minute signed links) |
| Side view of the chosen look (addendum A5, approximate, max 1 per client) | Draft in `ai-drafts` (24 h); if shared, `ai-looks/{org}/{booking}-side.jpg` | Same as the draft / the shared look | Client; owner if shared |
| Reference photos (path A, often other people) | Server memory only → interpreter + image model | Duration of the request; never stored or logged; no identification | Nobody at Noble |
| Draft results (not chosen) | Private bucket `ai-drafts` | **24 hours**, then the cron job deletes them (or sooner, when the session ends with a booking) | The client's session only (unguessable ID) |
| Result saved by the client to the phone | The client's device only | The client decides | The client |
| Chosen result (only if attached) | Private bucket `ai-looks` + row `ai_looks` | Until **30 days after the visit date** (P4); at once if the booking is cancelled or the owner/client asks | Owner of that salon |
| Consent record | Table `ai_consents` | 3 years (proof of consent), **without any image** | Server only |
| Usage counters | `rate_limits`, `ai_usage` | Counters only; keys are hashes | Server only |

## Addendum A4 (2026-12-26): we now store a face photo, with consent — higher risk
When a client shares a look with the salon, the barber sees **now / wants** side by side, so we store
the client's current photo next to the preview. Before this, no client photo was ever stored.
- It happens only after an explicit, separate choice on the result screen ("Share with {salon}…: they'll
  see my current photo and this look. Deleted 30 days after my visit or if I cancel."), recorded in
  `ai_consents` (kind `share`, version `2026-12-26.1`). Without sharing, nothing changes: the photo is
  never stored.
- Stored photo: ≤1024 px, no metadata, private bucket, signed links only, same retention and deletion
  as the look. Not used for identification, templates or training.
- **Risk is higher** than before: a stored face photo of a named booking client is more sensitive
  under BIPA (IL), CUBI (TX), WA My Health My Data and CCPA "sensitive personal information", even
  though we do no face geometry. **The lawyer must review this flow and texts before real salons
  use it** (add to the open questions below).

## Hair analysis of the photo (2026-12-26, prod bug fix)
First real test: a bald client asked for a haircut and the model drew hair where none grows. The fix reads the
original photo before generating, so the preview stays honest (a haircut can only remove hair).
- What is read: hair coverage per scalp zone (top, crown, temples, sides, back: none / thin / normal / not
  visible), the hairline (normal / receding / bald), current length on top and sides, hair texture, and whether
  there is a beard. The JSON schema has **no other fields**: no face attributes, age, skin, ethnicity, identity.
- How: one call to the same vendor (Gemini text model) per photo, plus one comparison of the original and each
  result (did the result add hair?). Results stay in memory for that request only: **never stored**, never
  logged (logs keep only the verdict "feasible / partial / not feasible" and whether a result was rejected).
- The client UI gets a reduced copy (zones, hairline, texture, length on top, beard yes/no) to show an honest
  note and to filter example cards; it is not sent anywhere else.
- Our view: this is hair and scalp analysis, not biometrics (no face geometry, no template, no identification).
  **The lawyer should confirm** (question 9). The consent text now names it: "to check where your hair grows
  (hair only)"; consent version `2026-12-26.2`.

## Retention schedule (public text, draft)
"We delete the photo you upload as soon as your preview is created; we never store it.
Previews you do not choose are deleted within 24 hours. If you attach a preview to a booking,
we keep it so your barber can see it, and delete it 30 days after your appointment, or right away
if the appointment is cancelled. You can ask us to delete it at any time at privacy@noblelink.app."
(Address to be confirmed; it must be a real inbox.)

## Consent text (draft for the lawyer)
> **Try a new look with AI.** To create a preview, we send your photo to our AI provider
> ([vendor name]) to draw a new hairstyle on it. We don't keep your photo: it is deleted as soon as
> the preview is made. We don't use it to identify you or to train AI. If you attach a preview to
> your booking, [Salon] can see it until 30 days after your appointment.
> Read the [AI Photo Policy](/legal/ai-photos).
> ☐ I am 18 or older. ☐ This is a photo of me. ☐ I agree to the processing described above.

Second consent at attach: ☐ "Share this image with [Salon] for my appointment."

## Abuse and safety
- **Minors:** 18+ self-attestation; text "Adults only"; vendor safety filters. No age estimation by us
  (it would itself be face analysis). Check the chosen vendor's age rules (Gemini API terms: API clients must not be aimed at under-18s; OpenAI: to be read before stage 2).
  Lawyer to confirm this is enough.
- **Someone else's photo:** attestation "this is a photo of me" + one face only (rejected by the
  vendor/prompt) + no download button for drafts on the page beyond the client's own view. Residual risk accepted.
- **NSFW / harmful edits:** free text ≤200 chars, a block-list, the vendor's moderation on input and
  output; the prompt is built by the server from the preset + sanitised text and is limited to hair.
- **Reference photos of other people (path A):** used only as a haircut guide, never stored, never
  identified, names stripped; the client confirms the use; the image model is told not to copy the face.
  Lawyer question: is a transient reference of a third party OK under BIPA and right-of-publicity rules?
- **Deepfake misuse:** output limited to hairstyle changes, small size (1024px), no API for third parties.

## Owner (salon) terms
Owners turn the feature on themselves and accept short terms once: they use the image only to
serve that client, they don't download or share it, and Noble deletes it on schedule.
Noble is the processor for the salon; the lawyer decides who is the "private entity" under BIPA.

## Open questions for the lawyer
1. Does generative hair editing of a selfie fall under BIPA "scan of face geometry"? Same for TX/WA.
2. Is checkbox consent in the booking flow a valid "written release" (BIPA allows electronic signature)?
3. Who must publish the retention policy: Noble, the salon, or both?
4. Is 18+ self-attestation enough, or do we need more?
5. Is the vendor's processing (with ZDR) a "disclosure" that needs separate consent? (We already name the vendor.)
6. Do we need an arbitration clause or other wording changes in `/legal/terms` and `/legal/privacy`?
7. Insurance: does our current cover (if any) include privacy claims?
8. Addendum A4: is storing the client's current photo (only when they share the look with the salon, 30 days after the visit) acceptable with the share checkbox as consent? Does it change the answers to 1–3 (BIPA written release, retention policy publisher)?
9. Hair analysis: is reading hair coverage, hairline and beard from the selfie (in memory, not stored, schema limited to hair) outside BIPA/CUBI "biometric identifier"? Is the added consent wording enough?
