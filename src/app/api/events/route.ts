import { NextRequest } from 'next/server'
import { allow, clientIp } from '@/lib/rate-limit'
import { parseEventBody, recordEvent } from '@/lib/marketing-events'

// Spec 008 A2 + 009: public funnel events (page views, sign-up and onboarding steps). Allow-listed names and paths, rate-limited,
// always 204 (a broken analytics call must never show an error or block the page). No cookies are set.
export async function POST(req: NextRequest) {
  let body: unknown = null
  try { body = JSON.parse(await req.text()) } catch { /* junk */ }
  const input = parseEventBody(body)
  if (!input) return new Response(null, { status: 204 })
  const ip = clientIp(req)
  if (!(await allow([{ scope: 'events:ip', value: ip, limit: 120, windowSeconds: 3600 }]))) {
    return new Response(null, { status: 204 })
  }
  await recordEvent(input.name, input.path, input.attribution, ip, req.headers.get('user-agent') ?? '', input.detail)
  return new Response(null, { status: 204 })
}
