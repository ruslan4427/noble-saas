import { NextResponse } from 'next/server'
import { appConfig } from '@/lib/app-links'

export const dynamic = 'force-dynamic'

// Spec 006 stage A · public switches the dashboard and the business app read at runtime, so turning the client
// app's store links on needs no new app build. Nothing private: a flag and the public store URLs. no-store: the app's
// HTTP cache would otherwise keep an old answer after the flag changes.
export function GET() {
  return NextResponse.json(appConfig(), { headers: { 'Cache-Control': 'no-store' } })
}
