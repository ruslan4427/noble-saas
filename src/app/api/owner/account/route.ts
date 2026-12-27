import { NextRequest, NextResponse, after } from 'next/server'
import { z } from 'zod'
import { requireOwner, ownerFail, H } from '@/lib/owner/auth'
import { requestOwnerDeletion } from '@/lib/owner/delete'

export const dynamic = 'force-dynamic'
const Body = z.object({ confirm_name: z.string().max(200) }).strict()

// Spec 007 · 2d: the owner deletes their account from the app (Apple 5.1.1(v)). See src/lib/owner/delete.ts.
export async function DELETE(req: NextRequest) {
  const o = await requireOwner(req)
  if (!o.ok) return o.response
  let body: unknown
  try { body = await req.json() } catch { return ownerFail(400, 'INVALID_DATA') }
  const p = Body.safeParse(body)
  if (!p.success) return ownerFail(400, 'INVALID_DATA')
  const r = await requestOwnerDeletion(o.owner.user, o.owner.salon?.id ?? null, p.data.confirm_name)
  if (!r.ok) return NextResponse.json({ code: r.code, error: r.error }, { status: r.status, headers: H })
  after(r.notify)
  return NextResponse.json({ ok: true, purge_after: r.purge_after }, { headers: H })
}
