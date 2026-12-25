import { describe, expect, it, vi } from 'vitest'
import { attachAiLook } from './attach-client'

const choice = { sessionId: 's-1', draftId: 'd-1', attach: true }
const ok = () => vi.fn(async () => new Response('{"ok":true}', { status: 200 })) as unknown as typeof fetch

describe('attachAiLook', () => {
  it('posts session, draft, booking and share consent', async () => {
    const f = ok()
    expect(await attachAiLook(choice, 'b-1', f)).toBe(true)
    const [url, init] = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toBe('/api/ai-looks/attach')
    expect(JSON.parse(init.body)).toEqual({ session_id: 's-1', draft_id: 'd-1', booking_id: 'b-1', share_consent: true })
  })

  it('does nothing without a choice, without share consent or without a booking id', async () => {
    const f = ok()
    expect(await attachAiLook(null, 'b-1', f)).toBe(false)
    expect(await attachAiLook({ ...choice, attach: false }, 'b-1', f)).toBe(false)
    expect(await attachAiLook(choice, undefined, f)).toBe(false)
    expect(await attachAiLook(choice, '', f)).toBe(false)
    expect(f).not.toHaveBeenCalled()
  })

  it('never throws: network error or 404 (feature off) just returns false', async () => {
    const boom = vi.fn(async () => { throw new Error('offline') }) as unknown as typeof fetch
    expect(await attachAiLook(choice, 'b-1', boom)).toBe(false)
    const off = vi.fn(async () => new Response('', { status: 404 })) as unknown as typeof fetch
    expect(await attachAiLook(choice, 'b-1', off)).toBe(false)
  })
})
