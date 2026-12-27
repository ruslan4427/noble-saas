import { createServerClient } from '@supabase/ssr'
import type { User } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { supabaseAdmin } from '@/lib/supabase-server'

// Who is calling? Accepts either `Authorization: Bearer <access token>` or the
// Supabase session cookies the browser client sets (same-origin fetch sends them).
export async function getSessionUser(req: Request): Promise<User | null> {
  const header = req.headers.get('authorization') ?? ''
  if (header.toLowerCase().startsWith('bearer ')) {
    const token = header.slice(7).trim()
    if (!token) return null
    const { data, error } = await supabaseAdmin.auth.getUser(token)
    return error ? null : data.user
  }

  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
  )
  const { data, error } = await supabase.auth.getUser()
  return error ? null : data.user
}

export type OwnerCheck =
  | { ok: true; user: User; orgId: string }
  | { ok: false; response: NextResponse }

// The caller must be signed in, have a confirmed email, and own `orgId`.
export async function requireOrgOwner(req: Request, orgId: unknown): Promise<OwnerCheck> {
  const user = await getSessionUser(req)
  if (!user) return { ok: false, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  if (!user.email_confirmed_at) {
    return { ok: false, response: NextResponse.json({ error: 'Email not verified' }, { status: 403 }) }
  }
  // Spec 007: accounts of the client app (phone sign-in, spec 006) never own a salon.
  if ((user.app_metadata as { role?: string } | undefined)?.role === 'client') {
    return { ok: false, response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }
  if (typeof orgId !== 'string' || !orgId) {
    return { ok: false, response: NextResponse.json({ error: 'Missing org_id' }, { status: 400 }) }
  }
  const { data: org } = await supabaseAdmin
    .from('organizations')
    .select('id')
    .eq('id', orgId)
    .eq('owner_id', user.id)
    .maybeSingle()
  if (!org) return { ok: false, response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  return { ok: true, user, orgId }
}

// Same as requireOrgOwner, but the org is taken from an existing booking.
export async function requireBookingOwner(
  req: Request,
  bookingId: unknown,
): Promise<OwnerCheck> {
  if (typeof bookingId !== 'string' || !bookingId) {
    return { ok: false, response: NextResponse.json({ error: 'Missing bookingId' }, { status: 400 }) }
  }
  const user = await getSessionUser(req)
  if (!user) return { ok: false, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  const { data: booking } = await supabaseAdmin
    .from('bookings').select('org_id').eq('id', bookingId).maybeSingle()
  // Same answer for "no such booking" and "not yours": do not confirm that an id exists.
  if (!booking) return { ok: false, response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  return requireOrgOwner(req, booking.org_id)
}
