# Spec 003 · Owner terms for the AI hairstyle consultant (DRAFT, not published)

Status: draft 2026-12-25, version `2026-12-25.1` (`AI_OWNER_TERMS_VERSION`). **Not published.**
It goes into `/legal/terms` only after Ruslan's "yes", and before real salons turn the feature
on it should be read by a lawyer (spec decision 13).

## Position (Ruslan, 25.12)
The consultant is an **optional tool**. The salon owner decides to turn it on for their clients
and is responsible for how it is used, just as a phone maker or a photo app is not responsible
for the photos people take and share. Noble provides the tool and processes the images **on the
owner's behalf**. Noble keeps the protections it controls anyway: client consent checkboxes,
no storage of originals, automatic deletion, owner-only access.

## Short text in the dashboard (shown when the owner turns the toggle on)
> **AI hairstyle consultant**
> Your clients can try a haircut on their own photo before booking, and attach the result to the
> appointment. It is off until you turn it on.
> By turning it on you confirm that:
> - you offer this feature to your clients by your own choice and are responsible for its use at your business;
> - you will get any consent your clients need under the laws where you operate (Noble shows
>   every client a consent screen before any photo is used, but this does not replace your own obligations);
> - you will use attached images only to serve that client's appointment, and won't download, share or publish them;
> - Noble processes the images for you, as your service provider, under the AI Photo Policy:
>   originals are never stored, unattached results are deleted within 24 hours, attached
>   results 30 days after the visit.
>
> ☐ I agree to the AI consultant terms (version 2026-12-25.1). [Read the full terms]
> [Turn on]

We record the version and the time of acceptance (`organizations.ai_terms_version`, `ai_terms_accepted_at`).
When the version changes, the feature turns off for that salon until the owner accepts again.

## Draft clause for /legal/terms (§ "AI hairstyle consultant")
1. **Optional feature.** The AI hairstyle consultant ("Consultant") is off by default. An Account
   Owner may turn it on for their booking page. By turning it on, the Owner accepts this section.
2. **Owner responsibility.** The Owner decides whether to offer the Consultant to their clients and is
   responsible for that decision. This includes giving any notices and getting any consents that
   apply where the Owner does business, and using attached images only to serve the client who
   attached them. The Owner must not download, share, publish or reuse attached images for any other purpose.
3. **Noble's role.** Noble processes client photos and generated images on the Owner's behalf and on
   the Owner's instructions, only to provide the Consultant. Noble does not sell these images, does not
   use them to identify anyone, does not build face templates, and does not use them to train AI
   models. Noble uses a third-party AI provider on its paid service terms, which do not allow the
   provider to use the content to improve its products.
4. **Client protections Noble applies.** Before any photo is used, the client sees a consent screen.
   Original and reference photos are not stored. Results the client does not attach are deleted within
   24 hours. Attached results are deleted 30 days after the appointment, or at once if it is cancelled.
   The Owner can delete an attached result at any time.
5. **No guarantee.** Generated images are previews to help the client and the barber talk. They do not
   promise the result of a haircut.
6. **Turning it off.** The Owner can turn the Consultant off at any time. Noble may suspend it at any
   time, for example to control cost or abuse, or if the law changes.
7. **Indemnity.** The Owner will indemnify Noble against claims that arise from the Owner's use of the
   Consultant in breach of this section. (Wording and enforceability: lawyer.)

## Open points for the lawyer (short)
- Does "Owner = controller, Noble = service provider/processor" hold for BIPA, which applies to any
  "private entity" in possession of biometric data? Noble may still be in scope directly.
- Is a click-through acceptance enough for the indemnity clause?
