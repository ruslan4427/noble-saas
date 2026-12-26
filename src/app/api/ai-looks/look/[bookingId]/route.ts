import { NextRequest, NextResponse } from 'next/server'
import { aiFeatureOn } from '@/lib/ai-looks/config'
import { lookForBooking, deleteLookForBooking } from '@/lib/ai-looks/service'
import { cutCardText } from '@/lib/ai-looks/prompts'
import { requireBookingOwner } from '@/lib/auth'
import { fail, unavailable } from '@/lib/ai-looks/http'
import { logger } from '@/lib/logger'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ bookingId: string }> }

// The attached look of one booking, for the salon owner only: 10-minute signed URL + cut card.
export async function GET(req: NextRequest, { params }: Ctx) {
  if (!aiFeatureOn()) return unavailable()
  const { bookingId } = await params
  const auth = await requireBookingOwner(req, bookingId)
  if (!auth.ok) return auth.response
  const look = await lookForBooking(bookingId)
  if (!look) return fail(404, 'NOT_FOUND')
  return NextResponse.json({ url: look.url, original_url: look.original_url, side_url: look.side_url, cut_card_text: cutCardText(look.stored), path: look.stored.path, created_at: look.created_at, delete_after: look.delete_after })
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  if (!aiFeatureOn()) return unavailable()
  const { bookingId } = await params
  const auth = await requireBookingOwner(req, bookingId)
  if (!auth.ok) return auth.response
  const ok = await deleteLookForBooking(bookingId)
  logger.info({ event: 'ai_look_deleted_by_owner', orgId: auth.orgId, ok })
  return ok ? NextResponse.json({ ok: true }) : fail(404, 'NOT_FOUND')
}
