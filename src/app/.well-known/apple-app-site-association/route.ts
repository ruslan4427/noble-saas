import { NextResponse } from 'next/server'
import { appleAppSiteAssociation } from '@/lib/app-links'

export const dynamic = 'force-dynamic'

// iOS fetches this (through Apple's CDN) to learn which paths open the Noble app. 404 until APPLE_APP_ID is set.
export function GET() {
  const body = appleAppSiteAssociation()
  if (!body) return new NextResponse('Not found', { status: 404 })
  return NextResponse.json(body, { headers: { 'Cache-Control': 'public, max-age=3600' } })
}
