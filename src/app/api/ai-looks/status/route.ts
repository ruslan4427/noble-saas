import { aiFeatureOn } from '@/lib/ai-looks/config'
import { NextRequest, NextResponse } from 'next/server'
import { availability } from '@/lib/ai-looks/service'
import { AI_LIMITS } from '@/lib/ai-looks/config'

export const dynamic = 'force-dynamic'

// Public: is the AI consultant offered on this salon page? Only a boolean; no reasons leak.
export async function GET(req: NextRequest) {
  if (!aiFeatureOn()) return NextResponse.json({ available: false })
  const slug = req.nextUrl.searchParams.get('slug') ?? ''
  if (!slug || slug.length > 80) return NextResponse.json({ available: false })
  const a = await availability({ slug })
  return NextResponse.json({ available: a.ok, tries_per_client: AI_LIMITS.triesPerClient })
}
