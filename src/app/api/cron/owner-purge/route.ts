import { NextResponse } from 'next/server'
import { purgeDeletedSalons } from '@/lib/owner/delete'
import { logger } from '@/lib/logger'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Spec 007 · 2d: deletes salons 30 days after the owner deleted the account. Does nothing unless
// OWNER_PURGE_ENABLED=true (Ruslan's switch) and the owner_deletion.sql columns exist.
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const r = await purgeDeletedSalons()
    logger.info({ event: 'owner_purge_run', ...r })
    return NextResponse.json({ ok: true, ...r })
  } catch (err) {
    logger.error({ event: 'owner_purge_run_failed', err })
    return NextResponse.json({ ok: false }, { status: 500 })
  }
}
