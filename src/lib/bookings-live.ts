'use client'
// Live dashboard (2026-12-26): the barber sees new, cancelled and moved bookings without a reload.
// One path for every trigger: take a small snapshot of upcoming bookings and diff it with the last one.
// Triggers: Supabase Realtime (postgres_changes on bookings for this org, RLS applies; needs
// specs/004-live-dashboard/sql/bookings_realtime.sql), the tab becoming visible / focused again, and a poll
// every 45 s while the tab is visible. Without the SQL, Realtime stays silent and the poll does the job.
import { useEffect, useRef } from 'react'
import { createClient } from '@/lib/supabase'

export interface LiveRow { id: string; status: string; date: string; time_slot: string; master_id: string; client_name: string }

const sig = (r: LiveRow) => `${r.status}|${r.date}|${r.time_slot}|${r.master_id}`

/** What changed between two snapshots. The first snapshot (prev = null) is a baseline: nothing is "added". */
export function diffSnapshots(prev: Map<string, string> | null, next: LiveRow[]): { changed: boolean; added: LiveRow[]; snapshot: Map<string, string> } {
  const snapshot = new Map(next.map((r) => [r.id, sig(r)]))
  if (!prev) return { changed: false, added: [], snapshot }
  const added = next.filter((r) => !prev.has(r.id) && r.status !== 'cancelled')
  let changed = added.length > 0 || prev.size !== snapshot.size
  if (!changed) for (const [id, s] of snapshot) if (prev.get(id) !== s) { changed = true; break }
  return { changed, added, snapshot }
}

export const LIVE_POLL_MS = 45_000

export function useBookingsLive(orgId: string | undefined, onChange: (e: { added: LiveRow[] }) => void, pollMs = LIVE_POLL_MS) {
  const cb = useRef(onChange)
  useEffect(() => { cb.current = onChange }, [onChange])

  useEffect(() => {
    if (!orgId) return
    const supabase = createClient()
    let prev: Map<string, string> | null = null
    let alive = true
    let running = false
    let again = false
    let debounce: ReturnType<typeof setTimeout> | undefined

    async function check() {
      if (running) { again = true; return }
      running = true
      try {
        const since = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)
        const { data, error } = await supabase.from('bookings')
          .select('id, status, date, time_slot, master_id, client_name')
          .eq('org_id', orgId).gte('date', since).order('date').order('time_slot').limit(300)
        if (!alive || error || !data) return
        const d = diffSnapshots(prev, data as LiveRow[])
        prev = d.snapshot
        if (d.changed) cb.current({ added: d.added })
      } finally {
        running = false
        if (again && alive) { again = false; void check() }
      }
    }
    const soon = () => { clearTimeout(debounce); debounce = setTimeout(() => void check(), 400) }

    void check() // baseline
    const channel = supabase.channel(`bookings-live-${orgId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', filter: `org_id=eq.${orgId}` }, soon)
      .subscribe()
    const onVisible = () => { if (document.visibilityState === 'visible') soon() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    const timer = setInterval(() => { if (document.visibilityState === 'visible') void check() }, pollMs)

    return () => {
      alive = false
      clearTimeout(debounce)
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
      void supabase.removeChannel(channel)
    }
  }, [orgId, pollMs])
}
