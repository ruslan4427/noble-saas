// The AI consultant terms version the owner accepts (spec 003 A2). Shared so the business app sends the same.
export const AI_OWNER_TERMS_VERSION = '2026-12-26.1' // term 4: current photo stored when the client shares (addendum A4)

/** The owner terms, word for word as the web Settings card (src/components/AiLooksSettings.tsx, en). */
export const AI_OWNER_TERMS_EN = [
  'You offer this feature to your clients by your own choice and are responsible for its use at your business.',
  'You will get any consent your clients need under the laws where you operate. Noble shows every client a consent screen before any photo is used, but this does not replace your own obligations.',
  'You will use attached images only to serve that client\'s appointment, and won\'t download, share or publish them.',
  'Noble processes the images for you, as your service provider: a client\'s current photo is stored only if they share their look with you, unshared results are deleted within 24 hours, shared looks and photos 30 days after the visit.',
] as const

/** "Our work" rights confirmation, word for word as the web (en). */
export const WORKS_RIGHTS_TEXT_EN = 'I took this photo or own the rights to it, and the person in it agreed that it may be shown on our booking page and used as a haircut example in the AI consultant.'
