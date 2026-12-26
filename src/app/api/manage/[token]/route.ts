import { NextRequest, NextResponse, after } from 'next/server'
import { z } from 'zod'
import { allow, clientIp, tooMany } from '@/lib/rate-limit'
import { loadManaged, cancelByClient, rescheduleByClient } from '@/lib/booking/manage'

// Spec 005: the client's manage page talks to this route. The token in the URL is the only key:
// no booking id is ever taken from the client. Wrong, expired and unknown tokens all get the same 404.
export const dynamic = 'force-dynamic'
const H = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }
const notFound = () => NextResponse.json({ code: 'NOT_FOUND', error: 'This link is not valid any more.' }, { status: 404, headers: H })

export async function GET(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params
  if (!(await allow([{ scope: 'manage:view', value: clientIp(req), limit: 30, windowSeconds: 600 }]))) return tooMany()
  const m = await loadManaged(token)
  if (!m) return notFound()
  return NextResponse.json(m.view, { headers: H })
}

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('cancel') }),
  z.object({ action: z.literal('reschedule'), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) }),
])

export async function POST(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params
  if (!(await allow([
    { scope: 'manage:act', value: clientIp(req), limit: 10, windowSeconds: 600 },
    { scope: 'manage:tok', value: token.slice(0, 64), limit: 10, windowSeconds: 3600 },
  ]))) return tooMany()
  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ code: 'INVALID_DATA', error: 'Invalid request.' }, { status: 400, headers: H }) }
  const parsed = Body.safeParse(body)
  if (!parsed.success) return NextResponse.json({ code: 'INVALID_DATA', error: 'Invalid request.' }, { status: 400, headers: H })

  const m = await loadManaged(token)
  if (!m) return notFound()
  if (!m.view.active) return NextResponse.json({ code: 'NOT_ACTIVE', error: 'This booking is no longer active.' }, { status: 409, headers: H })
  if (!m.view.can_change) return NextResponse.json({ code: 'TOO_LATE', error: 'It is too late to change this booking online. Please call the salon.' }, { status: 403, headers: H })

  const r = parsed.data.action === 'cancel'
    ? await cancelByClient(m)
    : await rescheduleByClient(m, token, parsed.data.date, parsed.data.time)
  if (!r.ok) return NextResponse.json({ code: r.code, error: r.error }, { status: r.status, headers: H })
  after(r.notify)
  const fresh = await loadManaged(token)
  return NextResponse.json(fresh?.view ?? { ok: true }, { headers: H })
}
