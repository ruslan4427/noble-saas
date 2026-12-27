// Spec 007 · 2b: the web dashboard changes bookings only through /api/owner/bookings* (the same server code as
// the business app). The server checks the slot, uses the salon's time zone and sends the client the messages.
// Browser-side helpers; the session cookie authenticates the owner.

export type OwnerChange = { ok: true } | { ok: false; status: number; error: string }

async function send(url: string, method: 'POST' | 'PATCH', body: unknown, f: typeof fetch): Promise<OwnerChange> {
  try {
    const res = await f(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    if (res.ok) return { ok: true }
    const j = await res.json().catch(() => ({})) as { error?: string }
    return { ok: false, status: res.status, error: j.error || 'Could not save the change. Please try again.' }
  } catch {
    return { ok: false, status: 0, error: 'No connection. Please try again.' }
  }
}

/**
 * Status buttons of the dashboard. "cancelled" goes to the cancel route, which tells the client
 * (email, SMS only with consent, app push).
 */
export function setBookingStatus(id: string, status: string, f: typeof fetch = fetch): Promise<OwnerChange> {
  const path = `/api/owner/bookings/${encodeURIComponent(id)}`
  if (status === 'cancelled') return send(`${path}/cancel`, 'POST', { notify_client: true }, f)
  return send(path, 'PATCH', { status }, f)
}

/** Drag-and-drop move: date + time on the salon's clock, optionally another barber. The client is told. */
export function moveBookingTo(id: string, to: { date: string; time: string; master_id?: string }, f: typeof fetch = fetch): Promise<OwnerChange> {
  return send(`/api/owner/bookings/${encodeURIComponent(id)}`, 'PATCH', { date: to.date, time: to.time.slice(0, 5), ...(to.master_id ? { master_id: to.master_id } : {}), notify_client: true }, f)
}
