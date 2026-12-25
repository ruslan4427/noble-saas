import { NextResponse } from 'next/server'
import { cleanup } from '@/lib/ai-looks/service'
import { logger } from '@/lib/logger'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Retention (privacy.md): drafts > 24h, looks past visit + 30 days or of cancelled bookings,
// consents > 3 years. Called by .github/workflows/cron.yml. Before the SQL is run: { skipped: true }.
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const r = await cleanup()
    logger.info({ event: 'ai_cleanup', ...r })
    return NextResponse.json({ ok: true, ...r })
  } catch (err) {
    logger.error({ event: 'ai_cleanup_failed', err })
    return NextResponse.json({ ok: false }, { status: 500 })
  }
}
