'use client'
// Spec 006 stage A · the salon's QR code (its booking link) and salon code, under "Your booking page".
// The QR is the same link as the copy button, so it works today for the web page and later opens the app.
// The salon code shows only once the SQL has run (specs/006-client-app/sql/salon_code.sql) AND the client app is in
// the stores (CLIENT_APP_STORE_LINKS, read from /api/app-config): until then owners see no code for an app that
// does not exist yet. The QR is always shown.
import QRCode from 'qrcode'
import { useEffect, useMemo, useState } from 'react'
import { BTN_SECONDARY, BTN_SM } from '@/components/ui'

type Lang = 'en' | 'es'
const T = {
  en: { qr: 'QR code', qrSub: 'Print it for the mirror or the front desk. Clients point their camera at it to book.', download: 'Download PNG', code: 'Salon code', codeSub: 'Clients type it in the noblelink app to find your salon.', copy: 'Copy code', copied: 'Copied' },
  es: { qr: 'Código QR', qrSub: 'Imprímelo para el espejo o la recepción. Los clientes lo escanean con la cámara para reservar.', download: 'Descargar PNG', code: 'Código del salón', codeSub: 'Los clientes lo escriben en la app noblelink para encontrar tu salón.', copy: 'Copiar código', copied: 'Copiado' },
} as const

const QUIET = 4

/** QR modules for a link (pure; also used by the PNG export). */
export function qrMatrix(link: string): { size: number; dark: (x: number, y: number) => boolean } {
  const m = QRCode.create(link, { errorCorrectionLevel: 'M' }).modules
  return { size: m.size, dark: (x, y) => !!m.data[y * m.size + x] }
}

/** One SVG path for all dark modules, in module units with a 4-module quiet zone. */
export function qrPath(link: string): { d: string; n: number } {
  const q = qrMatrix(link)
  let d = ''
  for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.dark(x, y)) d += `M${x + QUIET} ${y + QUIET}h1v1h-1z`
  return { d, n: q.size + QUIET * 2 }
}

function downloadPng(link: string, slug: string) {
  const q = qrMatrix(link)
  const n = q.size + QUIET * 2
  const scale = Math.floor(1200 / n)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = n * scale
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#000'
  for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.dark(x, y)) ctx.fillRect((x + QUIET) * scale, (y + QUIET) * scale, scale, scale)
  const a = document.createElement('a')
  a.href = canvas.toDataURL('image/png')
  a.download = `noble-qr-${slug}.png`
  a.click()
}

export default function SalonQr({ link, slug, code, lang }: { link: string; slug: string; code?: string | null; lang: Lang }) {
  const t = T[lang]
  const { d, n } = useMemo(() => qrPath(link), [link])
  const [copied, setCopied] = useState(false)
  const [appLive, setAppLive] = useState(false)
  useEffect(() => {
    let live = true
    fetch('/api/app-config').then((r) => (r.ok ? r.json() : null))
      .then((c: { client_app_store_links?: boolean } | null) => { if (live) setAppLive(c?.client_app_store_links === true) })
      .catch(() => {})
    return () => { live = false }
  }, [])
  const copy = async () => {
    if (!code) return
    try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { /* the code is visible and selectable */ }
  }
  return (
    <div className="mt-5 pt-5 border-t border-border flex flex-col sm:flex-row gap-5">
      <svg role="img" aria-label={`${t.qr}: ${link}`} viewBox={`0 0 ${n} ${n}`} shapeRendering="crispEdges"
        className="w-36 h-36 flex-none rounded-control border border-border bg-white">
        <rect width={n} height={n} fill="#fff" />
        <path d={d} fill="#000" />
      </svg>
      <div className="min-w-0 flex flex-col gap-4">
        <div>
          <p className="font-semibold text-sm text-ink">{t.qr}</p>
          <p className="text-ink-muted text-xs mt-0.5 mb-2">{t.qrSub}</p>
          <button onClick={() => downloadPng(link, slug)} className={`${BTN_SECONDARY} ${BTN_SM}`}>{t.download}</button>
        </div>
        {code && appLive && (
          <div>
            <p className="font-semibold text-sm text-ink">{t.code}</p>
            <p className="text-ink-muted text-xs mt-0.5 mb-2">{t.codeSub}</p>
            <div className="flex items-center gap-3">
              <code className="bg-surface-muted px-3 py-2 rounded-control text-ink text-base font-semibold tracking-[0.08em] select-all">{code}</code>
              <button onClick={copy} className={`${BTN_SECONDARY} ${BTN_SM}`} aria-live="polite">{copied ? t.copied : t.copy}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
