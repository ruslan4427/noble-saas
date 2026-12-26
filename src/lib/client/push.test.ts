import { describe, it, expect, vi, beforeEach } from 'vitest'

const st = { acc: null as { id: string; notify_sms_too: boolean } | null, devs: [] as { expo_push_token: string }[], disabled: [] as string[] }
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: { from: (t: string) => {
  const b: Record<string, unknown> = {}
  Object.assign(b, {
    select: () => b, eq: () => (t === 'client_devices' ? Object.assign(Promise.resolve({ data: st.devs }), b) : b),
    maybeSingle: async () => ({ data: st.acc, error: null }),
    update: () => ({ in: async (_k: string, v: string[]) => { st.disabled.push(...v); return {} } }),
  })
  return b
} } }))

import { pushOrSms } from './push'

const T1 = 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaa]', T2 = 'ExponentPushToken[bbbbbbbbbbbbbbbbbbbb]'
const msg = { title: 'Chop Chop', body: 'Reminder', data: { kind: 'booking_reminder' as const, booking_id: 'b1' } }
let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  process.env.CLIENT_APP_ENABLED = 'true'
  st.acc = { id: 'c1', notify_sms_too: false }; st.devs = [{ expo_push_token: T1 }]; st.disabled = []
  fetchMock = vi.fn(async () => new Response(JSON.stringify({ data: [{ status: 'ok' }] }), { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
})

describe('push first, SMS fallback', () => {
  it('dark (flag off): SMS exactly as before, no push call', async () => {
    process.env.CLIENT_APP_ENABLED = ''
    const sms = vi.fn(async () => {})
    expect(await pushOrSms('+13035550123', msg, sms)).toBe('sms')
    expect(sms).toHaveBeenCalledTimes(1); expect(fetchMock).not.toHaveBeenCalled()
  })
  it('no account / no device: SMS', async () => {
    st.acc = null; const sms = vi.fn(async () => {})
    expect(await pushOrSms('+13035550123', msg, sms)).toBe('sms'); expect(sms).toHaveBeenCalled()
  })
  it('push accepted: no SMS', async () => {
    const sms = vi.fn(async () => {})
    expect(await pushOrSms('+13035550123', msg, sms)).toBe('push'); expect(sms).not.toHaveBeenCalled()
    const sent = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)
    expect(sent).toEqual([expect.objectContaining({ to: T1, title: 'Chop Chop', data: msg.data })])
  })
  it('client asked for SMS too: both', async () => {
    st.acc = { id: 'c1', notify_sms_too: true }; const sms = vi.fn(async () => {})
    expect(await pushOrSms('+13035550123', msg, sms)).toBe('push+sms'); expect(sms).toHaveBeenCalled()
  })
  it('push failed (HTTP error or dead token): SMS; dead tokens are switched off', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 500 }))
    const sms = vi.fn(async () => {})
    expect(await pushOrSms('+13035550123', msg, sms)).toBe('sms')
    st.devs = [{ expo_push_token: T1 }, { expo_push_token: T2 }]
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ status: 'error', details: { error: 'DeviceNotRegistered' } }, { status: 'error', details: { error: 'MessageRateExceeded' } }] }), { status: 200 }))
    expect(await pushOrSms('+13035550123', msg, sms)).toBe('sms')
    expect(st.disabled).toEqual([T1]); expect(sms).toHaveBeenCalledTimes(2)
  })
})
