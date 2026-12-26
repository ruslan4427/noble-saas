import { NextRequest, NextResponse } from 'next/server'
import { DeviceRegister, EXPO_TOKEN_RE } from '@shared/client-api'
import { requireClient, clientFail, H } from '@/lib/client/auth'
import { supabaseAdmin as db } from '@/lib/supabase-server'

export const dynamic = 'force-dynamic'

// Spec 006 · the app registers its Expo push token after the client allowed notifications, and removes it on
// sign-out or when notifications are turned off. A token moves to whoever signed in last on that device.
export async function POST(req: NextRequest) {
  const c = await requireClient(req)
  if (!c.ok) return c.response
  let body: unknown
  try { body = await req.json() } catch { return clientFail(400, 'INVALID_DATA') }
  const p = DeviceRegister.safeParse(body)
  if (!p.success) return clientFail(400, 'INVALID_DATA')
  const { error } = await db.from('client_devices').upsert(
    { client_id: c.client.id, expo_push_token: p.data.token, platform: p.data.platform, push_enabled: true, last_seen_at: new Date().toISOString() },
    { onConflict: 'expo_push_token' },
  )
  if (error) return clientFail(503, 'SERVER_ERROR', 'Please try again.')
  return NextResponse.json({ ok: true }, { headers: H })
}

export async function DELETE(req: NextRequest) {
  const c = await requireClient(req)
  if (!c.ok) return c.response
  const token = req.nextUrl.searchParams.get('token') ?? ''
  if (!EXPO_TOKEN_RE.test(token)) return clientFail(400, 'INVALID_DATA')
  const { error } = await db.from('client_devices').delete().eq('expo_push_token', token).eq('client_id', c.client.id)
  if (error) return clientFail(503, 'SERVER_ERROR', 'Please try again.')
  return NextResponse.json({ ok: true }, { headers: H })
}
