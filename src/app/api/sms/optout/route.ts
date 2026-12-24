import { twilioSignature, safeEqual } from '@/lib/twilio'
import { supabaseAdmin as supabase } from '@/lib/supabase-server'
import { logger } from '@/lib/logger'

// Twilio inbound-SMS webhook (STOP / START keywords).
// Requests are accepted only with a valid X-Twilio-Signature (see lib/twilio.ts).
const EMPTY_TWIML = '<?xml version="1.0" encoding="UTF-8"?><Response></Response>'
const twiml = () => new Response(EMPTY_TWIML, { headers: { 'Content-Type': 'text/xml' } })

export async function POST(req: Request) {
  const token = process.env.TWILIO_AUTH_TOKEN
  const signature = req.headers.get('x-twilio-signature') ?? ''
  const text = await req.text()
  const params = new URLSearchParams(text)

  // Twilio signs the exact URL it called; behind a proxy req.url may differ in host,
  // so also accept the canonical public URL.
  const path = new URL(req.url).pathname + new URL(req.url).search
  const candidates = [req.url]
  if (process.env.NEXT_PUBLIC_APP_URL) candidates.push(process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, '') + path)
  const valid = !!token && !!signature &&
    candidates.some(u => safeEqual(twilioSignature(token, u, params), signature))
  if (!valid) {
    logger.warn({ event: 'sms_optout_bad_signature' })
    return new Response('Forbidden', { status: 403 })
  }

  try {
    const from = params.get('From') || ''
    const body = (params.get('Body') || '').trim().toUpperCase()
    if (!from) return twiml()
    const STOP_WORDS = ['STOP', 'STOPALL', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT']
    const START_WORDS = ['START', 'YES', 'UNSTOP']
    const isStop = STOP_WORDS.some(w => body === w || body.startsWith(w + ' '))
    const isStart = START_WORDS.includes(body)
    if (isStop || isStart) {
      await supabase.from('sms_consent').update({ consented: isStart }).eq('phone', from)
    }
  } catch (err) {
    logger.error({ event: 'sms_optout_failed', err })
  }
  return twiml()
}
