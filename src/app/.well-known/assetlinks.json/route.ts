import { NextResponse } from 'next/server'
import { assetLinks } from '@/lib/app-links'

export const dynamic = 'force-dynamic'

// Android App Links verification. 404 until ANDROID_CERT_SHA256 is set.
export function GET() {
  const body = assetLinks()
  if (!body) return new NextResponse('Not found', { status: 404 })
  return NextResponse.json(body, { headers: { 'Cache-Control': 'public, max-age=3600' } })
}
