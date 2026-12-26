'use client'
import { useEffect, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase'
import { toAmPm } from '@/lib/time'
import { useQueryState } from '@/lib/url-state'
import { STATUS_STYLE, ACTION_STYLE, STAFF_COLORS } from '@/components/status'
import { SEG_TRACK, seg, CHIP } from '@/components/ui'
import { AiLookPanel } from '@/components/AiLookPanel'
import { aiLookIds } from '@/components/aiLooksApi'

interface Booking {
  id: string
  client_name: string
  client_phone: string
  service_name: string
  date: string
  time_slot: string
  price_cents: number
  status: string
  master_id: string
}

interface Staff {
  id: string
  name: string
}

interface Props {
  orgId: string
  staff: Staff[]
  /** Bumped by the live dashboard (useBookingsLive): reload quietly, without the spinner. */
  refreshKey?: number
  /** Bookings that just arrived live: highlighted for a few seconds. */
  highlightIds?: ReadonlySet<string>
}

// ── Status config ──────────────────────────────────────────────────────────
const STATUS_CONFIG: Record<string, { label: string; style: string }> = {
  pending:   { label: 'Pending',   style: STATUS_STYLE.pending.chip },
  confirmed: { label: 'Confirmed', style: STATUS_STYLE.confirmed.chip },
  completed: { label: 'Completed', style: STATUS_STYLE.completed.chip },
  cancelled: { label: 'Cancelled', style: STATUS_STYLE.cancelled.chip },
  no_show:   { label: 'No-show',   style: STATUS_STYLE.no_show.chip },
}

// Quick actions available per status
const STATUS_ACTIONS: Record<string, { action: string; label: string; style: string }[]> = {
  pending: [
    { action: 'confirmed', label: 'Confirm', style: ACTION_STYLE.confirmed },
    { action: 'cancelled', label: 'Cancel',  style: ACTION_STYLE.cancelled },
  ],
  confirmed: [
    { action: 'completed', label: 'Complete', style: ACTION_STYLE.completed },
    { action: 'no_show',   label: 'No-show',  style: ACTION_STYLE.no_show },
    { action: 'cancelled', label: 'Cancel',   style: ACTION_STYLE.cancelled },
  ],
  completed: [],
  cancelled: [],
  no_show:   [],
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00')
  const today = new Date()
  const tomorrow = new Date(today); tomorrow.setDate(today.getDate() + 1)
  const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1)
  if (d.toDateString() === today.toDateString()) return 'Today'
  if (d.toDateString() === tomorrow.toDateString()) return 'Tomorrow'
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?'
}

// Display only: +1XXXXXXXXXX → (XXX) XXX-XXXX; anything else as stored
export function formatPhone(raw: string): string {
  const m = /^\+?1?(\d{3})(\d{3})(\d{4})$/.exec(raw.replace(/[\s().-]/g, ''))
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : raw
}

// Desktop (≥1024px) table columns: Time · Client · Service · Barber · Price · Status · expand
const TABLE_COLS = 'lg:grid lg:grid-cols-[96px_minmax(200px,1.3fr)_minmax(0,1fr)_minmax(120px,0.7fr)_64px_128px_20px] lg:gap-4'

// ── Booking Row ────────────────────────────────────────────────────────────
// Small marker: the client attached an AI look (spec 003).
const LookMark = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-label="AI look attached" role="img" className="inline-block flex-none text-accent-ink">
    <path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z" />
  </svg>
)

function BookingRow({ booking, staffMap, staffIndex, onStatusChange, hasLook = false, isNew = false }: {
  hasLook?: boolean
  isNew?: boolean
  booking: Booking
  staffMap: Map<string, string>
  staffIndex: Map<string, number>
  onStatusChange: (id: string, status: string) => Promise<void>
}) {
  const [expanded, setExpanded] = useState(false)
  const [updating, setUpdating] = useState<string | null>(null)

  const statusCfg = STATUS_CONFIG[booking.status] ?? STATUS_CONFIG.confirmed
  const actions = STATUS_ACTIONS[booking.status] ?? []

  const chip = (
    <span className={`${CHIP} ${statusCfg.style}`}>
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${STATUS_STYLE[booking.status]?.dot ?? STATUS_STYLE.confirmed.dot}`} />
      {statusCfg.label}
    </span>
  )
  const chevron = (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"
      className={`text-ink-muted transition-transform flex-none ${expanded ? 'rotate-180' : ''}`}>
      <polyline points="6 9 12 15 18 9"/>
    </svg>
  )

  async function handleAction(newStatus: string) {
    setUpdating(newStatus)
    await onStatusChange(booking.id, newStatus)
    setUpdating(null)
  }

  return (
    <div className={`border-b border-border last:border-0 transition-colors duration-700 ${isNew ? 'bg-accent-soft' : ''}`} data-new={isNew || undefined}>
      <button
        onClick={() => setExpanded(v => !v)}
        className="w-full px-5 py-3 flex items-center gap-3 hover:bg-surface-hover transition text-left"
        aria-expanded={expanded}>
        {/* < 1024px: ListRow */}
        <span className="contents lg:hidden">
        {/* Date badge */}
        <div className="flex-none w-16 sm:w-[76px]">
          <p className="text-ink text-sm font-semibold leading-5 tabular-nums whitespace-nowrap">{toAmPm(booking.time_slot)}</p>
          <p className="text-ink-muted text-xs leading-4 whitespace-nowrap">{formatDate(booking.date)}</p>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-ink font-medium text-sm truncate">{booking.client_name}{hasLook && <> <LookMark /></>}</p>
          <p className="text-ink-muted text-xs truncate">
            {booking.service_name}
            {staffMap.get(booking.master_id) && ` · ${staffMap.get(booking.master_id)}`}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-none">
          <span className="text-ink text-sm font-semibold tabular-nums">${(booking.price_cents / 100).toFixed(0)}</span>
          {chip}
          {chevron}
        </div>
        </span>

        {/* ≥ 1024px: DataTable row */}
        <span className={`hidden ${TABLE_COLS} lg:items-center lg:w-full text-sm`}>
          <span className="whitespace-nowrap">
            <span className="block text-ink font-semibold tabular-nums leading-5">{toAmPm(booking.time_slot)}</span>
            <span className="block text-ink-muted text-xs leading-4">{formatDate(booking.date)}</span>
          </span>
          <span className="flex items-center gap-3 min-w-0">
            <span aria-hidden="true" className="grid place-items-center flex-none w-8 h-8 rounded-full bg-accent-soft text-accent-ink text-xs font-semibold">{initials(booking.client_name)}</span>
            <span className="min-w-0">
              <span className="block text-ink font-semibold truncate leading-5">{booking.client_name}{hasLook && <> <LookMark /></>}</span>
              <span className="block text-ink-muted text-xs font-mono whitespace-nowrap leading-4">{formatPhone(booking.client_phone)}</span>
            </span>
          </span>
          <span className="text-ink truncate">{booking.service_name}</span>
          <span className="flex items-center gap-2 min-w-0 text-ink">
            {staffMap.get(booking.master_id) ? (
              <>
                <span aria-hidden="true" className="flex-none w-2 h-2 rounded-full" style={{ background: STAFF_COLORS[(staffIndex.get(booking.master_id) ?? 0) % STAFF_COLORS.length].dot }} />
                <span className="truncate">{staffMap.get(booking.master_id)}</span>
              </>
            ) : <span className="text-ink-muted">—</span>}
          </span>
          <span className="text-right text-ink font-semibold tabular-nums">${(booking.price_cents / 100).toFixed(0)}</span>
          <span>{chip}</span>
          {chevron}
        </span>
      </button>

      {/* Expanded */}
      {expanded && (
        <div className="px-5 pb-4 pt-1 bg-surface-hover border-t border-border">
          {/* Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs mb-3 mt-1">
            <div>
              <p className="text-ink-muted">Phone</p>
              <a href={`tel:${booking.client_phone}`} className="text-ink-secondary hover:text-ink transition">{booking.client_phone}</a>
            </div>
            <div>
              <p className="text-ink-muted">Date</p>
              <p className="text-ink-secondary">{new Date(booking.date + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' })} at {toAmPm(booking.time_slot)}</p>
            </div>
            <div>
              <p className="text-ink-muted">Service</p>
              <p className="text-ink-secondary">{booking.service_name}</p>
            </div>
            <div>
              <p className="text-ink-muted">Master</p>
              <p className="text-ink-secondary">{staffMap.get(booking.master_id) || '—'}</p>
            </div>
          </div>

          {hasLook && <div className="mb-3"><AiLookPanel bookingId={booking.id} /></div>}

          {/* Quick actions */}
          {actions.length > 0 && (
            <div className="flex gap-2 flex-wrap mt-2">
              {actions.map(({ action, label, style }) => (
                <button
                  key={action}
                  onClick={() => handleAction(action)}
                  disabled={!!updating}
                  className={`text-xs font-semibold px-3 py-1.5 rounded-control border transition disabled:bg-surface-muted disabled:text-ink-muted disabled:cursor-not-allowed ${style}`}>
                  {updating === action ? (
                    <span className="flex items-center gap-1.5">
                      <svg className="animate-spin w-3 h-3" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeDasharray="30 70"/></svg>
                      {label}...
                    </span>
                  ) : label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── Main Component ─────────────────────────────────────────────────────────
export default function RecentBookings({ orgId, staff, refreshKey = 0, highlightIds }: Props) {
  const [bookings, setBookings] = useState<Booking[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useQueryState<'upcoming' | 'recent'>('list', 'upcoming', ['upcoming', 'recent'])
  const supabase = createClient()
  const [lookIds, setLookIds] = useState<Set<string>>(new Set())
  useEffect(() => { let alive = true; aiLookIds(orgId).then((s) => { if (alive) setLookIds(s) }); return () => { alive = false } }, [orgId])

  const staffMap = new Map(staff.map(s => [s.id, s.name]))
  const staffIndex = new Map(staff.map((s, i) => [s.id, i]))

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true)
    const today = new Date().toISOString().split('T')[0]
    let query = supabase
      .from('bookings').select('*').eq('org_id', orgId)
      .order('date', { ascending: filter === 'upcoming' })
      .order('time_slot', { ascending: true })
      .limit(20)

    if (filter === 'upcoming') {
      query = query.gte('date', today).not('status', 'in', '("cancelled","completed","no_show")')
    } else {
      query = query.lte('date', today)
    }

    const { data } = await query
    setBookings(data || [])
    setLoading(false)
  }, [orgId, filter])

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load() }, [load])
  useEffect(() => {
    if (!refreshKey) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(true)
    aiLookIds(orgId).then(setLookIds)
  }, [refreshKey]) // eslint-disable-line react-hooks/exhaustive-deps

  async function handleStatusChange(bookingId: string, newStatus: string) {
    // Optimistic update
    setBookings(prev => prev.map(b => b.id === bookingId ? { ...b, status: newStatus } : b))

    const { error } = await supabase
      .from('bookings')
      .update({ status: newStatus })
      .eq('id', bookingId)

    if (error) {
      console.error('Status update failed:', error)
      // Rollback
      load()
    }
  }

  const todayStr = new Date().toISOString().split('T')[0]
  const todayBookings = bookings.filter(b => b.date === todayStr)
  const otherBookings = bookings.filter(b => b.date !== todayStr)

  return (
    <div className="bg-surface border border-border rounded-card overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-border">
        <div>
          <h3 className="font-semibold text-ink">Bookings</h3>
          {!loading && filter === 'upcoming' && (
            <p className="text-ink-muted text-xs mt-0.5">
              {todayBookings.length > 0 ? `${todayBookings.length} today` : 'No bookings today'}
              {otherBookings.length > 0 && ` · ${otherBookings.length} upcoming`}
            </p>
          )}
        </div>
        <div className={SEG_TRACK}>
          {(['upcoming', 'recent'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f}
              className={seg(filter === f)}>
              {f === 'upcoming' ? 'Upcoming' : 'Recent'}
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      {loading ? (
        <div className="flex items-center justify-center py-10">
          <svg className="animate-spin w-5 h-5 text-accent-ink" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeDasharray="30 70"/>
          </svg>
        </div>
      ) : bookings.length === 0 ? (
        <div className="px-5 py-10 text-center">
          <p className="text-ink-muted text-sm">{filter === 'upcoming' ? 'No upcoming bookings' : 'No recent bookings'}</p>
          <p className="text-ink-muted text-xs mt-1">Bookings will appear here when clients book online</p>
        </div>
      ) : (
        <div>
          <div aria-hidden="true" className={`hidden ${TABLE_COLS} px-5 py-2.5 border-b border-border text-ink-muted text-[11px] leading-4 font-semibold uppercase tracking-[0.08em] whitespace-nowrap`}>
            <span>Time</span><span>Client</span><span>Service</span><span>Barber</span><span className="text-right">Price</span><span>Status</span><span />
          </div>
          {filter === 'upcoming' && todayBookings.length > 0 && (
            <>
              <div className="px-5 py-2 bg-surface-muted border-b border-border">
                <p className="text-ink-muted text-xs font-semibold uppercase tracking-[0.08em]">Today</p>
              </div>
              {todayBookings.map(b => (
                <BookingRow key={b.id} booking={b} staffMap={staffMap} staffIndex={staffIndex} onStatusChange={handleStatusChange} hasLook={lookIds.has(b.id)} isNew={highlightIds?.has(b.id) ?? false} />
              ))}
            </>
          )}
          {otherBookings.length > 0 && (
            <>
              {filter === 'upcoming' && todayBookings.length > 0 && (
                <div className="px-5 py-2 bg-surface-muted border-y border-border">
                  <p className="text-ink-muted text-xs font-semibold uppercase tracking-[0.08em]">Upcoming</p>
                </div>
              )}
              {otherBookings.map(b => (
                <BookingRow key={b.id} booking={b} staffMap={staffMap} staffIndex={staffIndex} onStatusChange={handleStatusChange} hasLook={lookIds.has(b.id)} isNew={highlightIds?.has(b.id) ?? false} />
              ))}
            </>
          )}
          {bookings.length >= 20 && (
            <div className="px-5 py-3 border-t border-border text-center">
              <p className="text-ink-muted text-xs">Showing 20 most recent. Use Calendar tab to see all.</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
