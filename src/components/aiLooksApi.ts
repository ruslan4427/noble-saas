'use client'
// Spec 003 · authenticated fetch for the owner's AI-looks endpoints (Bearer token, like /api/staff).
import { createClient } from '@/lib/supabase'

export async function ownerFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const { data: { session } } = await createClient().auth.getSession()
  return fetch(input, { ...init, headers: { ...(init.headers ?? {}), ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}) } })
}

// One request per org per page load for the list of bookings that have a look.
const lookIdsCache = new Map<string, Promise<Set<string>>>()
export function aiLookIds(orgId: string): Promise<Set<string>> {
  if (!lookIdsCache.has(orgId)) {
    lookIdsCache.set(orgId, ownerFetch(`/api/ai-looks/owner?org_id=${encodeURIComponent(orgId)}`)
      .then(async (r) => (r.ok ? new Set<string>((await r.json()).looks ?? []) : new Set<string>()))
      .catch(() => new Set<string>()))
  }
  return lookIdsCache.get(orgId)!
}
