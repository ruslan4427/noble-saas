import { describe, it, expect, vi } from 'vitest'
vi.mock('@/lib/ai-looks/service', () => ({ cleanup: async () => ({ drafts: 1, sessions: 1, looks: 0, consents: 0 }) }))
import { GET } from './route'

describe('GET /api/cron/ai-looks', () => {
  it('needs the cron secret', async () => {
    process.env.CRON_SECRET = 'sec'
    expect((await GET(new Request('http://x'))).status).toBe(401)
    const ok = await GET(new Request('http://x', { headers: { authorization: 'Bearer sec' } }))
    expect(ok.status).toBe(200)
    expect(await ok.json()).toMatchObject({ ok: true, drafts: 1 })
  })
})
