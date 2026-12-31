# Release feed (contract with noble-growth)

Spec 008 §B. One file per release: `releases/YYYY-MM-DD-<id>.md`. The marketing factory (`~/noble-growth`) reads
these files; it may state only what is in `facts`, and never anything in `forbidden_claims`.
**Do not change the fields without agreeing it with the noble-growth agent and Ruslan.** Adding a card is free.

```yaml
---
id: ai-consultant              # = <id> in the file name; also utm_campaign
date: "2026-12-25"             # = date in the file name (quoted)
status: live                   # live | beta | soon
audience: client               # owner | barber | client (main audience)
title: AI haircut preview before you book            # English, ≤ 60
one_liner: "…"                 # English, ≤ 120 characters
facts: ["…"]                   # exact claims checked against the code, English
forbidden_claims: ["…"]        # what must not be said or implied
screenshots: [specs/…/x.jpg]   # repo paths, must exist (may be [] until captured)
demo_url: /salon/noble-demo     # path on www.noblelink.app or null
cta_url: "https://www.noblelink.app/?utm_source=instagram&utm_medium=social&utm_campaign=<id>"
# optional (agreed with noble-growth 2026-12-31, their spec 007 §B3); cards without them stay valid
screenshots_shows: ["…"]       # one caption per screenshot, same order and count (English, ≤ 200)
marketing_hook: "…"            # suggested first line of a post (English, ≤ 80), never beyond facts
not_before: "2027-01-13"       # do not post before this date (US Eastern)
---
Short description: what shipped, PRs, where the facts were checked.
```

- `releases/schema.json` (JSON Schema 2020-12) is generated from `scripts/releases.mjs`; do not edit it by hand.
- Check: `npm run releases:check` (runs in CI). All cards as JSON: `node scripts/releases.mjs --json`.
- Rules the script enforces beyond the schema: id/date match the file name, cta_url is on www.noblelink.app with
  utm_source=instagram, utm_medium=social, utm_campaign=<id>, screenshots exist, body is not empty.
- Who writes cards: the noble-saas agent, when a feature is merged (live) or goes to testers (beta). Facts are
  checked against the code at that moment; when behaviour changes, the card is updated in the same PR.
- Screens: `releases/media/<id>/` (committed). Captions in `screenshots_shows` say what each image shows and whether the
  data is demo (all screens are from the demo salon or synthetic data; never real clients).
- Brand: `brand/tokens.json` + `brand/logo/*.svg` (generated, `npm run brand:tokens`). Screens: `scripts/capture-marketing.mjs`.
