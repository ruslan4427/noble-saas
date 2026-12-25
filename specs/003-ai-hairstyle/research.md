# Spec 003 · Research: how people choose a haircut and how barbers work

Desk research, 2026-12-25. No interviews yet. Sources are listed at the end, with dates where
the page shows one. Most sources are barber blogs or retailer editorials, i.e. opinion, not data.
The one consumer survey is a press release from a sponsored survey. **No statistic here is invented;
where a figure is missing, the text says so.** Validation with 3–5 barbers is in tasks.md stage 0.

## 1. How people choose a haircut

### Inspiration sources
- **Reference photos** saved from Instagram, TikTok or Pinterest, a friend, or a public figure.
  Barber guides agree that a photo plus words is the best brief [S3, S4, S5].
- **"Same as last time."** Many clients stay with one look and one barber. Sport Clips/Talker
  Research (2,000 US men, July 2025) [S1]: the average man has kept the same style for **7 years**,
  **55%** have never considered changing it, and **57%** have one specific person they go to.
- **Celebrities** are a smaller source than expected. A 2015 industry study [S7] (old) found that
  men rarely look to celebrities.
- Per [S1], the average man gets **10 haircuts a year**, so a visit every ~5 weeks.

### Fears and friction (why an AI preview can help)
From [S1]: **21%** feel nervous asking for a new style; **23%** have been afraid to ask for a cut
they wanted; **17%** asked for a "watered-down" version; **45%** considered a change but hesitated.
**36%** said a reference photo worked well, and of those **88%** said the stylist matched it.
Common fears in barber guides (qualitative, no figures) [S3, S4, S5]: too short; "it won't suit me";
"I can't style it myself"; the photo person has different hair (density, texture, hairline).
**Takeaway:** the barrier is uncertainty and communication, not lack of ideas. The preview should
lower the risk ("see it on you") and give the client words the barber understands.

### What really decides whether a cut works (what barbers assess)
From the open barbering textbook [S2] and barber guides [S3, S4, S5, S6]:
| Factor | Why it matters | How we get it (no biometrics) |
|---|---|---|
| Texture: straight / wavy / curly / coily (afro) | Same cut behaves very differently; curly hair shrinks and is often kept longer with a tapered side [S8] | Client picks one (self-description) |
| Density / thickness: thin / medium / thick | Thin hair cannot hold some volume styles; thick hair needs weight removal | Client picks one |
| Current length on top | You can't cut longer than what's there | Client picks: very short / ~1" / ~2–3" / 4"+ |
| Hairline / thinning at the temples or crown | Some styles expose it, others hide it | Client may tick "thinning or receding" (optional, self-reported) |
| Cowlicks / growth direction | Decides fringe direction, parting and how short the crown can go [S2] | Not asked in v1 (the barber checks it in person); mentioned in the cut card note |
| Beard | Part of the overall look; trends treat it with the cut [S9] | Client picks: none / keep / trim / line-up |
| Lifestyle and work rules | Office vs. trades vs. sport (helmet, swimming) | Client picks one |
| Daily styling time | A style that needs 10 min of product fails on a 1-min person | Client picks: 0–1 / ~5 / 10+ min |
| Upkeep / visit frequency and budget | Skin fades look sharp for 1–3 weeks; tapers and scissor cuts grow out softer [S6, S10] | Derived from the card; shown to the client |
Face shape is used by barbers [S11], but **we do not analyse it** (BIPA, see privacy.md).
In v1 we neither ask about it nor give advice based on it.

## 2. How a barber consultation works
Typical steps (textbook [S2] + guides [S3–S5]):
1. **Listen:** what does the client want, what did they have before, what did they not like.
2. **Look at references:** photo(s); the barber points out what will differ on the client's hair.
3. **Assess** the hair in person: texture, density, growth patterns (cowlicks, crown, nape), hairline.
4. **Lifestyle:** work, sport, styling time and products, how often they come.
5. **Agree in barber language:** guard numbers for sides/back, inches on top, fade or taper type and
   height, neckline, line-up, texture, beard. The barber repeats it back.
6. **Cut, check halfway, finish**, and show how to style it.

### Barber vocabulary (used in our cut card)
- **Guard numbers (Wahl, most common):** #½ ≈ 1.5 mm (1/16"), #1 = 3 mm (1/8"), #2 = 6 mm (1/4"),
  #3 ≈ 10 mm (3/8"; some Wahl pages say 9 mm), #4 = 13 mm (1/2"), #5 = 16 mm (5/8"), #6 = 19 mm (3/4"),
  #7 = 22 mm (7/8"), #8 = 25 mm (1") [S12]. "#0" usually means no guard or a closed lever. Sizes vary
  by brand and shop [S4], so the card always shows **mm/inches next to the number**.
- **Fade:** sides go short into skin or near-skin. **Low / mid / high** = how high the shortest part
  climbs. **Skin fade** = down to bare skin. **Taper** = a gradual shortening, usually only at the
  sideburns and nape, usually not to skin [S6].
- **Scissor over comb / clipper over comb:** softer, longer sides without clipper lines [S6].
- **Line-up / edge-up / shape-up:** a sharp line along the natural hairline [S6].
- **Texturizing:** point cutting, razoring, thinning for movement and less bulk [S6].
- **Neckline:** block (square), rounded, tapered (most natural growing out) [S6].
- **Top:** in inches, e.g. "1½ inches on top" [S3, S4].

### Typical misunderstandings (qualitative)
"Just a trim" and "short" mean different things to different people. Guard numbers vary between
shops. A photo shows hair of a different type or density. "Fade" vs. "taper" gets confused.
Half an inch is a big difference on top [S3, S4]. **Our answer:** the preview image plus a cut card
in barber terms, with mm/inches, plus an honest note on what may differ.

## 3. Trends 2025–2026 (gallery of 12)
Sources [S9, S10, S13–S15] are editorials and barber blogs. They broadly agree on these themes:
textured and natural finishes; **taper and low/mid fades** stay; softer, longer, more scissor work;
**textured (French) crop**; **modern mullet**; **buzz cut** in a sharper version; curly hair kept
longer with tapered sides; wavy/medium lengths; beard shaped with the cut.
Braids, twists and 360 waves are a core part of many US barbershops' work, but **we found no
verified 2026 trend source for them**. We include them because they are common services, not
because a source calls them trends.

| # | Card | Who it suits (self-described hair) | Styling / upkeep |
|---|---|---|---|
| 1 | Low taper, textured top | Any texture; medium-thick | 2–5 min, matte paste; visit 3–5 wks |
| 2 | Textured crop (French crop) + mid fade | Straight/wavy; medium-thick; hides a high hairline with the fringe | 1–3 min; visit 2–4 wks |
| 3 | Buzz cut + line-up | Any; good for thinning hair; no styling | 0 min; visit 2–3 wks |
| 4 | Modern mullet (soft, tapered sides) | Wavy/curly; medium-thick; needs length at the back | 3–5 min; visit 4–6 wks |
| 5 | Curly top + taper | Curly/coily; length kept on top | 2–5 min curl cream; visit 3–5 wks |
| 6 | Scissor cut, medium length (flow) | Straight/wavy; medium-thick; needs 3"+ now | 5 min; visit 5–8 wks |
| 7 | Classic side part, scissor-over-comb sides | Straight/wavy; office-friendly | 3–5 min; visit 3–5 wks |
| 8 | Curtains / middle part | Straight/wavy; 3–4" on top | 5 min; visit 4–6 wks |
| 9 | Textured quiff + low fade | Medium-thick; 2–3" on top | 5–10 min; visit 3–4 wks |
| 10 | High skin fade, short top (high and tight 2.0) | Any; sport and helmets | 0–1 min; visit 1–3 wks |
| 11 | Waves / short coily + taper + line-up | Coily (afro-textured) | brushing routine; visit 2–3 wks |
| 12 | Twists or braids + taper | Coily/curly; needs length for twists | depends; visit 2–4 wks for the taper |
Optional unisex cards (only if pilot salons offer them): textured pixie, shag / wolf cut.
No source was verified for these, so they are not in v1 by default.
Card images: drawn illustrations or AI-made people who don't exist, never photos of real people.

## 4. Implications for the product (see prompt.md)
1. A **3–5 question self-description** gives the model what a barber sees, without biometrics.
2. **Barber terms in the output** (cut card) solve the communication problem, which is the real barrier [S1].
3. **Honesty about what's achievable:** length and density can't be added by a haircut.
   Hair grows roughly half an inch a month (common figure; confirm with a dermatology source before
   quoting it in the UI). If a card needs more length than the client has, show the achievable
   version and say "in about N months".
4. Model risk to test in the spike: drift of skin tone, age or facial features, and weaker results
   on coily hair. Score these separately for each texture.

## Sources
- [S1] Talker Research for Sport Clips, "How men can overcome their haircut anxiety", survey 2025-07-23..28, published 2025-08-19. talkerresearch.com/how-men-can-overcome-their-haircut-anxiety/
- [S2] *Barbering Techniques for Hairstylists*, Ch. 1 "Client Consultation and Analysis", open textbook, BCcampus. opentextbc.ca/barberingtechniquesforhairstylists/chapter/the-design-consultation/ (page blocked automated reading on 2026-12-25; cited from the search summary, to re-read by hand)
- [S3] The Modest Man, "How to talk to your barber", Ian Chandler, 2023-08-24. themodestman.com/how-to-talk-to-your-barber/
- [S4] Inquirer, "How to ask your barber for the haircut you want", 2019-03-27. inquirer.com/life/men-haircut-how-to-ask-barbers-hair-styles-length-type-20190327.html
- [S5] MEL Magazine, "What do I tell my barber…" (no date seen). melmagazine.com
- [S6] StyleSeat, "Barber terms" (no date shown). styleseat.com/blog/barber-terms/
- [S7] Salon Today, "The 2015 Men's Grooming Study". salontoday.com/370823/the-2015-mens-grooming-study
- [S8] Trend summary in search results: curly hair kept longer with tapered sides (source page not opened; treat as unverified).
- [S9] Harry Rosen, "Grooming and hair care trends for 2026" (no date shown; quotes from The Manor Barbershop, Blind Barber, The Nite Owl Barber Shop). harryrosen.com/en/editorial/grooming-and-hair-care-trends-for-2026
- [S10] Pall Mall Barbers, "Trending haircuts to start 2026 strong". pallmallbarbers.com/pmb-news/trending-haircuts-to-start-2026-strong/
- [S11] Real Men Real Style, "Men's haircuts 2026 by face shape" (context only; we don't use face shape). realmenrealstyle.com/mens-haircuts-2026-face-shape/
- [S12] Wahl UK, "Black plastic attachment comb" + "Clipper cutting lengths"; Wahl USA #1 1/8" product page. wahl.co.uk, wahlusa.com
- [S13] Tommy Gun's, "Hairstyle trend predictions for 2026". us.tommyguns.com/blogs/how-to/hairstyle-trend-predictions-for-2026-cuts-you-need-to-know
- [S14] MenZone, "Barbershop trends 2026". menzone.ca/blog/?p=2984
- [S15] MR Porter, "What is going on with men's hair?" (page blocked automated reading; cited from search summary). mrporter.com/journal/grooming/hair-microtrends-men-25467668
