---
id: ai-consultant
date: "2026-12-25"
status: live
audience: client
title: AI haircut preview before you book
one_liner: Clients upload a selfie on the salon's booking page and see a haircut on their own photo before they book.
facts:
  - "Three ways to choose: upload 1-3 reference photos, describe the cut in words, or browse 10 ideas for your hair type."
  - "Before making a preview, Noble checks the hair on the photo; a style that needs hair where it does not grow is refused and the try is not used."
  - "Each client gets up to 3 tries by default; the salon owner can set 1-3 in Settings."
  - "The client can attach the chosen look to the booking so the barber sees it, with a cut card for the barber."
  - "One side view per visit for the chosen look."
  - "An attached look is deleted 30 days after the visit, or right away if the booking is cancelled."
  - "It is on by default for new salons; the owner can turn it off."
forbidden_claims:
  - "The real haircut will look exactly like the preview (the app itself says the result depends on your hair)."
  - "Unlimited tries, or that it is free for salons without a plan or trial."
  - "It can show hair that the client does not have (it refuses on purpose)."
  - "Naming the AI vendor or model."
  - "Asking viewers to book at the demo salon chop-chop (it is a test salon)."
screenshots:
  - specs/006-client-app/ux-audit/ai-look/1-web-entry.jpg
  - specs/006-client-app/ux-audit/ai-look/4-web-hair.jpg
  - specs/006-client-app/ux-audit/ai-look/7-web-cards.jpg
demo_url: /salon/chop-chop
cta_url: "https://www.noblelink.app/?utm_source=instagram&utm_medium=social&utm_campaign=ai-consultant"
---
Spec 003 and its addendum (PRs #30–#43, 2026-12-25). Live in production: /api/ai-looks/status for chop-chop returns
available:true on 2026-12-30. Do not use specs/006-client-app/ux-audit/ai-look/8-web-result.jpg: it shows the
"Demo preview (AI is not connected yet)" mock. Verified in: shared/ai-looks/texts.ts, src/lib/ai-looks/config.ts,
src/components/AiLooksSettings.tsx, specs/003-ai-hairstyle/addendum-2026-12-26.md.
