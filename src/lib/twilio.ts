import { createHmac, timingSafeEqual } from 'crypto'

// X-Twilio-Signature = base64(HMAC-SHA1(auth token, full URL + each POST param
// name+value, params sorted by name)).
export function twilioSignature(authToken: string, url: string, params: URLSearchParams): string {
  const data = [...params.keys()].sort().reduce((acc, k) => acc + k + (params.get(k) ?? ''), url)
  return createHmac('sha1', authToken).update(Buffer.from(data, 'utf-8')).digest('base64')
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a), bb = Buffer.from(b)
  return ab.length === bb.length && timingSafeEqual(ab, bb)
}
