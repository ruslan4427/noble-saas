import { NextRequest, NextResponse } from 'next/server'
import type { OwnerMe } from '@shared/owner-api'
import { requireOwner, missingTable, H } from '@/lib/owner/auth'
import { supabaseAdmin as db } from '@/lib/supabase-server'

export const dynamic = 'force-dynamic'

// Spec 007 · the business app's first call after sign-in: who, which salon, what is switched on.
export async function GET(req: NextRequest) {
  const o = await requireOwner(req)
  if (!o.ok) return o.response
  const { user, salon } = o.owner
  const probe = await db.from('owner_devices').select('id', { head: true, count: 'exact' }).eq('user_id', user.id)
  const body: OwnerMe = {
    user: { id: user.id, email: user.email ?? null, name: (user.user_metadata as { full_name?: string } | undefined)?.full_name ?? null },
    salon: salon ? { ...salon, timezone: salon.timezone || 'America/New_York' } : null,
    billing_link: process.env.OWNER_BILLING_LINK === 'true',
    push_available: !missingTable(probe.error),
  }
  return NextResponse.json(body, { headers: H })
}
