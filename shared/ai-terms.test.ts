import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { AI_OWNER_TERMS_EN, WORKS_RIGHTS_TEXT_EN } from './ai-terms'

// The business app shows these texts; they must stay the same as the web Settings card.
describe('AI terms texts match the web', () => {
  const web = readFileSync(new URL('../src/components/AiLooksSettings.tsx', import.meta.url), 'utf8').replace(/\\'/g, "'")
  it('owner terms', () => { for (const t of AI_OWNER_TERMS_EN) expect(web).toContain(t) })
  it('works rights', () => { expect(web).toContain(WORKS_RIGHTS_TEXT_EN) })
})
