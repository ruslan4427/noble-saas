// Spec 003 · small helpers shared by the /api/ai-looks routes.
import { NextResponse, type NextRequest } from 'next/server'
import { randomUUID } from 'crypto'
import { DEVICE_COOKIE } from './service'

export const fail = (status: number, code: string, extra: Record<string, unknown> = {}) =>
  NextResponse.json({ code, ...extra }, { status })

export const unavailable = () => fail(404, 'UNAVAILABLE')

/** Random device id in an httpOnly cookie, so "3 tries" survives a new session on the same device. */
export function deviceId(req: NextRequest): { id: string; isNew: boolean } {
  const v = req.cookies.get(DEVICE_COOKIE)?.value
  if (v && /^[0-9a-f-]{36}$/i.test(v)) return { id: v, isNew: false }
  return { id: randomUUID(), isNew: true }
}

export function setDeviceCookie(res: NextResponse, id: string) {
  res.cookies.set(DEVICE_COOKIE, id, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/api/ai-looks', maxAge: 60 * 60 * 24 * 365 })
  return res
}

/** The existing device cookie only (never a new one): sessions are bound to it. */
export const knownDevice = (req: NextRequest): string | undefined => {
  const d = deviceId(req)
  return d.isNew ? undefined : d.id
}
