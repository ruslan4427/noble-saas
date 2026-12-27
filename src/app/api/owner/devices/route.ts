import { NextRequest, NextResponse } from 'next/server'
import { OwnerDeviceRegister, OWNER_EXPO_TOKEN_RE } from '@shared/owner-api'
import { requireOwner, ownerFail, missingTable, H } from '@/lib/owner/auth'
import { supabaseAdmin as db } from '@/lib/supabase-server'

export const dynamic = 'force-dynamic'

// Spec 007 · the business app registers its push token for the owner's salon (after the owner allowed
// notifications) and removes it on sign-out. A token moves to whoever signed in last on that phone.
// 404 while the owner_devices SQL has not run.
export async function POST(req: NextRequest) {
  const o = await requireOwner(req)
  if (!o.ok) return o.response
  if (!o.owner.salon) return ownerFail(409, 'NO_SALON', 'Create your salon first.')
  let body: unknown
  try { body = await req.json() } catch { return ownerFail(400, 'INVALID_DATA') }
  const p = OwnerDeviceRegister.safeParse(body)
  if (!p.success) return ownerFail(400, 'INVALID_DATA')
  const { token, platform, ...prefs } = p.data
  const { error } = await db.from('owner_devices').upsert(
    { user_id: o.owner.user.id, org_id: o.owner.salon.id, expo_push_token: token, platform, ...prefs, last_seen_at: new Date().toISOString() },
    { onConflict: 'expo_push_token' },
  )
  if (missingTable(error)) return ownerFail(404, 'UNAVAILABLE')
  if (error) return ownerFail(503, 'SERVER_ERROR', 'Please try again.')
  return NextResponse.json({ ok: true }, { headers: H })
}

export async function DELETE(req: NextRequest) {
  const o = await requireOwner(req)
  if (!o.ok) return o.response
  const token = req.nextUrl.searchParams.get('token') ?? ''
  if (!OWNER_EXPO_TOKEN_RE.test(token)) return ownerFail(400, 'INVALID_DATA')
  const { error } = await db.from('owner_devices').delete().eq('expo_push_token', token).eq('user_id', o.owner.user.id)
  if (missingTable(error)) return ownerFail(404, 'UNAVAILABLE')
  if (error) return ownerFail(503, 'SERVER_ERROR', 'Please try again.')
  return NextResponse.json({ ok: true }, { headers: H })
}
