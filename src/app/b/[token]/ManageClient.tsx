'use client'
// Spec 005: view one booking, cancel it, or move it to another free slot with the same barber
// and service. Every action is confirmed first; the server re-checks everything.
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { toAmPm, salonNow } from '@/lib/time'
import { displayPhone, telHref } from '@/lib/phone-display'
import GetTheApp from '@/components/GetTheApp'

interface View {
  salon: { name: string; slug: string; phone: string | null; address: string | null }
  barber: string; service: string; date: string; time: string; duration_min: number; price_cents: number
  status: string; active: boolean; can_change: boolean; window_hours: number; client_first_name: string
  org_id: string; master_id: string; tz?: string; changes_close_at?: string; started?: boolean
}
type Mode = 'view' | 'confirm-cancel' | 'pick' | 'confirm-move'
type Done = null | 'cancelled' | 'moved'

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring'
const BTN = `inline-flex items-center justify-center gap-2 rounded-control font-semibold min-h-[48px] px-5 transition-[background-color,transform] duration-150 active:scale-[0.98] disabled:opacity-50 ${FOCUS}`
const PRIMARY = `${BTN} bg-salon-accent text-salon-on-accent hover:bg-salon-accent-hover`
const SECONDARY = `${BTN} border border-border-control bg-surface text-ink hover:bg-surface-hover`
const DANGER = `${BTN} bg-danger-fill text-on-danger hover:bg-danger-fill-hover`
const CARD = 'rounded-card border border-border bg-surface'

const longDate = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })
const shortDay = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })
const dayNum = (d: string) => Number(d.slice(8, 10))
/** 14 days from the salon's today (not the browser's): YYYY-MM-DD strings. */
function nextDays(n: number, todayYmd: string): string[] {
  const [y, m, d] = todayYmd.split('-').map(Number); const out: string[] = []
  for (let i = 0; i < n; i++) { const x = new Date(Date.UTC(y, m - 1, d + i)); out.push(x.toISOString().slice(0, 10)) }
  return out
}

export default function ManageClient({ token }: { token: string }) {
  const [view, setView] = useState<View | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'gone' | 'limited'>('loading')
  const [mode, setMode] = useState<Mode>('view')
  const [done, setDone] = useState<Done>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [day, setDay] = useState<string | null>(null)
  const [slots, setSlots] = useState<{ time: string; available: boolean }[] | null>(null)
  const [time, setTime] = useState<string | null>(null)
  const today = view ? salonNow(view.tz).ymd : salonNow().ymd
  const days = useMemo(() => nextDays(14, today), [today])

  useEffect(() => {
    let alive = true
    fetch(`/api/manage/${encodeURIComponent(token)}`, { cache: 'no-store' }).then(async r => {
      if (!alive) return
      if (r.status === 429) return setState('limited')
      if (!r.ok) return setState('gone')
      setView(await r.json()); setState('ready')
    }).catch(() => alive && setState('gone'))
    return () => { alive = false }
  }, [token])

  const loadSlots = useCallback(async (d: string) => {
    if (!view) return
    setDay(d); setTime(null); setSlots(null)
    const q = new URLSearchParams({ date: d, staff_id: view.master_id, org_id: view.org_id, duration: String(view.duration_min) })
    const r = await fetch(`/api/availability?${q}`, { cache: 'no-store' }).catch(() => null)
    const j = r && r.ok ? await r.json() : { slots: [] }
    setSlots((j.slots ?? []).filter((s: { time: string; available: boolean }) => s.available && !(d === view.date && s.time === view.time)))
  }, [view])

  async function act(body: object, then: Done) {
    setBusy(true); setError('')
    const r = await fetch(`/api/manage/${encodeURIComponent(token)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
    setBusy(false)
    if (!r) { setError('No connection. Please try again.'); return }
    const j = await r.json().catch(() => ({}))
    if (!r.ok) {
      if (j.code === 'SLOT_OCCUPIED') { setError('That time was just taken. Please pick another.'); setMode('pick'); if (day) void loadSlots(day); return }
      if (j.code === 'TOO_LATE' || j.code === 'NOT_ACTIVE') { const fresh = await fetch(`/api/manage/${encodeURIComponent(token)}`, { cache: 'no-store' }).then(x => x.ok ? x.json() : null).catch(() => null); if (fresh) setView(fresh); setMode('view') }
      setError(j.error || 'Something went wrong. Please try again.'); return
    }
    if (j && j.salon) setView(j)
    setDone(then); setMode('view')
  }

  if (state === 'loading') return <Shell><div className={`${CARD} p-6 animate-pulse h-64`} aria-busy="true" /></Shell>
  if (state === 'limited') return <Shell><Notice title="Too many attempts" text="Please wait a few minutes and open the link again." /></Shell>
  if (state === 'gone' || !view) return <Shell><Notice title="This link has expired" text="Booking links work until the end of the visit day. For changes, contact the salon." /></Shell>

  const priceLabel = view.price_cents ? `$${Math.round(view.price_cents / 100)}` : null
  const phone = view.salon.phone
  const call = phone ? <a href={telHref(phone)} className={`${SECONDARY} w-full sm:w-auto`}>Call {displayPhone(phone)}</a> : null

  return (
    <Shell salon={view.salon.name}>
      {done === 'cancelled' && <Banner tone="ok" text="Your booking is cancelled. The salon has been told." />}
      {done === 'moved' && <Banner tone="ok" text="Done. Your booking has a new time." />}
      {error && <Banner tone="err" text={error} />}

      <section className={`${CARD} p-5 sm:p-6`} aria-labelledby="bk-title">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">{view.status === 'cancelled' ? 'Cancelled' : view.active ? 'Your booking' : 'Past booking'}</p>
        <h1 id="bk-title" className={`mt-1 text-[22px] leading-7 font-semibold tracking-[-0.01em] text-ink ${view.status === 'cancelled' ? 'line-through decoration-ink-muted' : ''}`}>
          {longDate(view.date)}, {toAmPm(view.time)}
        </h1>
        {view.client_first_name && view.active && <p className="text-sm text-ink-muted mt-1">Hi {view.client_first_name}, here is your appointment.</p>}
        <dl className="mt-5 divide-y divide-border text-sm">
          <Row k="Service" v={`${view.service}${priceLabel ? ` · ${priceLabel}` : ''}`} />
          {view.barber && <Row k="Barber" v={view.barber} />}
          <Row k="Duration" v={`${view.duration_min} min`} />
          {view.salon.address && <Row k="Where" v={view.salon.address} />}
        </dl>
      </section>

      {view.active && view.can_change && mode === 'view' && (
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button className={PRIMARY} onClick={() => { setError(''); setMode('pick'); if (!day) void loadSlots(view.date) }}>Reschedule</button>
          <button className={SECONDARY} onClick={() => { setError(''); setMode('confirm-cancel') }}>Cancel booking</button>
        </div>
      )}

      {view.active && !view.can_change && (
        <div className={`${CARD} mt-4 p-5`}>
          {view.started || view.window_hours === 0 ? (
            <p className="text-sm text-ink font-medium">This visit has started or passed, so it can’t be changed online.</p>
          ) : (
            <>
              <p className="text-sm text-ink font-medium">{closedAt(view) ? `Online changes closed at ${closedAt(view)}.` : 'Online changes are closed.'}</p>
              <p className="text-sm text-ink-muted mt-1">This salon closes them {view.window_hours} {view.window_hours === 1 ? 'hour' : 'hours'} before the visit.</p>
            </>
          )}
          <p className="text-sm text-ink-muted mt-1">{phone ? 'To cancel or move it, call the salon.' : 'To cancel or move it, contact the salon.'}</p>
          {call && <div className="mt-4">{call}</div>}
        </div>
      )}

      {mode === 'confirm-cancel' && (
        <div className={`${CARD} mt-4 p-5`} role="alertdialog" aria-labelledby="cc-t">
          <p id="cc-t" className="text-base font-semibold text-ink">Cancel this booking?</p>
          <p className="text-sm text-ink-muted mt-1">The time will be offered to other clients. This can’t be undone.</p>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button className={DANGER} disabled={busy} onClick={() => act({ action: 'cancel' }, 'cancelled')}>{busy ? 'Cancelling…' : 'Yes, cancel'}</button>
            <button className={SECONDARY} disabled={busy} onClick={() => setMode('view')}>Keep booking</button>
          </div>
        </div>
      )}

      {(mode === 'pick' || mode === 'confirm-move') && (
        <section className={`${CARD} mt-4 p-5`} aria-labelledby="pk-t">
          <p id="pk-t" className="text-base font-semibold text-ink">Pick a new time</p>
          <p className="text-sm text-ink-muted mt-1">Same service{view.barber ? ` with ${view.barber}` : ''}.</p>
          <div className="mt-4 -mx-5 px-5 flex gap-2 overflow-x-auto pb-1" role="listbox" aria-label="Day">
            {days.map(d => (
              <button key={d} role="option" aria-selected={day === d} onClick={() => { setMode('pick'); void loadSlots(d) }}
                className={`flex-none w-14 rounded-control border py-2 text-center transition-colors ${FOCUS} ${day === d ? 'bg-salon-accent text-salon-on-accent border-transparent' : 'bg-surface border-border text-ink hover:bg-surface-hover'}`}>
                <span className="block text-[11px] font-medium uppercase tracking-[0.04em] opacity-80">{shortDay(d)}</span>
                <span className="block font-semibold">{dayNum(d)}</span>
              </button>
            ))}
          </div>
          <div className="mt-4 min-h-[88px]">
            {day && slots === null && <p className="text-sm text-ink-muted">Loading times…</p>}
            {slots && slots.length === 0 && <p className="text-sm text-ink-muted">No free times this day. Try another day.</p>}
            {slots && slots.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {slots.map(s => (
                  <button key={s.time} aria-pressed={time === s.time} onClick={() => { setTime(s.time); setMode('confirm-move') }}
                    className={`rounded-control border min-h-[44px] text-sm font-semibold tabular-nums transition-colors ${FOCUS} ${time === s.time ? 'bg-salon-accent text-salon-on-accent border-transparent' : 'bg-surface border-border text-ink hover:bg-surface-hover'}`}>
                    {toAmPm(s.time)}
                  </button>
                ))}
              </div>
            )}
          </div>
          {mode === 'confirm-move' && day && time && (
            <div className="mt-4 rounded-control bg-surface-muted p-4" role="alertdialog" aria-labelledby="cm-t">
              <p id="cm-t" className="text-sm text-ink"><span className="text-ink-muted">Move to </span><b>{longDate(day)}, {toAmPm(time)}</b>?</p>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button className={PRIMARY} disabled={busy} onClick={() => act({ action: 'reschedule', date: day, time }, 'moved')}>{busy ? 'Saving…' : 'Confirm new time'}</button>
                <button className={SECONDARY} disabled={busy} onClick={() => setMode('pick')}>Back</button>
              </div>
            </div>
          )}
          {mode === 'pick' && <button className={`${SECONDARY} mt-5 w-full text-base sm:mt-4 sm:w-auto sm:min-h-[44px] sm:border-0 sm:bg-transparent sm:px-0 sm:text-sm sm:font-medium sm:text-ink-muted sm:hover:bg-transparent sm:hover:text-ink`} onClick={() => setMode('view')}>Keep current time</button>}
        </section>
      )}

      {done === 'cancelled' && (
        <Link href={`/salon/${view.salon.slug}`} className={`${PRIMARY} mt-4 w-full`}>Book another time</Link>
      )}
    </Shell>
  )
}

/** "11:00 AM" in the salon's time zone; adds the day when it was not the visit day. */
function closedAt(v: View): string | null {
  if (!v.changes_close_at) return null
  const at = new Date(v.changes_close_at); if (Number.isNaN(at.getTime())) return null
  const tz = v.tz || 'America/New_York'
  const time = at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: tz })
  const ymd = at.toLocaleDateString('en-CA', { timeZone: tz })
  return ymd === v.date ? time : `${time} on ${at.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: tz })}`
}
function Shell({ children, salon }: { children: React.ReactNode; salon?: string }) {
  return (
    <main className="mx-auto max-w-lg px-4 py-6 sm:py-10">
      <p className="text-base font-semibold text-ink mb-4 min-h-6">{salon ?? ''}</p>
      {children}
      <GetTheApp className="mt-6 text-center" />
      <p className="mt-8 text-center text-xs text-ink-muted">Powered by <Link href="/" className="font-semibold text-ink-secondary">noblelink</Link></p>
    </main>
  )
}
function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex gap-4 py-2.5"><dt className="w-24 flex-none text-ink-muted">{k}</dt><dd className="text-ink font-medium min-w-0">{v}</dd></div>
}
function Notice({ title, text }: { title: string; text: string }) {
  return <section className={`${CARD} p-6`}><h1 className="text-lg font-semibold text-ink">{title}</h1><p className="text-sm text-ink-muted mt-1">{text}</p></section>
}
function Banner({ tone, text }: { tone: 'ok' | 'err'; text: string }) {
  return <div role={tone === 'err' ? 'alert' : 'status'} className={`mb-4 rounded-control px-4 py-3 text-sm font-medium ${tone === 'ok' ? 'bg-success-soft text-ink' : 'bg-danger-soft text-ink'}`}>{text}</div>
}
