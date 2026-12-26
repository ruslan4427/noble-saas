import { NextRequest, NextResponse } from 'next/server'
import { MePatch, type ClientMe } from '@shared/client-api'
import { requireClient, clientFail, H } from '@/lib/client/auth'
import { deleteClientAccount } from '@/lib/client/account'
import { supabaseAdmin as db } from '@/lib/supabase-server'

export const dynamic = 'force-dynamic'

// Spec 006 · the signed-in client: read, update name/email, delete the account.
export async function GET(req: NextRequest) {
  const c = await requireClient(req)
  if (!c.ok) return c.response
  const me: ClientMe = { id: c.client.id, phone: c.client.phone, name: c.client.name, email: c.client.email }
  return NextResponse.json(me, { headers: H })
}

export async function PATCH(req: NextRequest) {
  const c = await requireClient(req)
  if (!c.ok) return c.response
  let body: unknown
  try { body = await req.json() } catch { return clientFail(400, 'INVALID_DATA') }
  const p = MePatch.safeParse(body)
  if (!p.success || !Object.keys(p.data).length) return clientFail(400, 'INVALID_DATA')
  const { data, error } = await db.from('client_accounts').update(p.data).eq('id', c.client.id).select('id, phone, name, email').single()
  if (error || !data) return clientFail(503, 'SERVER_ERROR', 'Please try again.')
  return NextResponse.json(data as ClientMe, { headers: H })
}

export async function DELETE(req: NextRequest) {
  const c = await requireClient(req)
  if (!c.ok) return c.response
  if (!(await deleteClientAccount(c.client.id))) return clientFail(503, 'SERVER_ERROR', 'Please try again.')
  return NextResponse.json({ deleted: true }, { headers: H })
}
