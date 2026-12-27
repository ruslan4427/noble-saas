import { NextRequest, NextResponse } from 'next/server'
import { requireOwner, ownerFail, H } from '@/lib/owner/auth'
import { groupClients, type ClientBookingRow } from '@/lib/owner/clients'
import { supabaseAdmin as db } from '@/lib/supabase-server'
import { logger } from '@/lib/logger'

export const dynamic = 'force-dynamic'
const MAX_ROWS = 5000

// Spec 007 · 2d: everyone who booked at the owner's salon, with visits, no-shows, last and next visit.
export async function GET(req: NextRequest) {
  const o = await requireOwner(req)
  if (!o.ok) return o.response
  const salon = o.owner.salon
  if (!salon) return ownerFail(409, 'NO_SALON', 'Create your salon first.')
  const { data, error } = await db.from('bookings').select('client_name, client_phone, client_email, date, status')
    .eq('org_id', salon.id).order('date', { ascending: false }).limit(MAX_ROWS)
  if (error) { logger.error({ event: 'owner_clients_failed', orgId: salon.id, err: error }); return ownerFail(500, 'SERVER_ERROR') }
  const today = new Date().toLocaleDateString('en-CA', { timeZone: salon.timezone || 'America/New_York' })
  return NextResponse.json({ clients: groupClients((data ?? []) as ClientBookingRow[], today), truncated: (data?.length ?? 0) >= MAX_ROWS }, { headers: H })
}
