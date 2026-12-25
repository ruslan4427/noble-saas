// Browser side of spec 003 step 5: after /api/bookings returns the new booking id,
// attach the client's chosen preview to it. Only when the client agreed to share it.
// Best effort: the booking is already made, so this never throws and never blocks the UI.

export interface AttachChoice {
  sessionId: string
  draftId: string
  attach: boolean
}

export async function attachAiLook(
  choice: AttachChoice | null | undefined,
  bookingId: unknown,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  if (!choice?.attach || typeof bookingId !== 'string' || !bookingId) return false
  try {
    const res = await fetcher('/api/ai-looks/attach', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        session_id: choice.sessionId,
        draft_id: choice.draftId,
        booking_id: bookingId,
        share_consent: true,
      }),
    })
    return res.ok
  } catch {
    return false
  }
}
