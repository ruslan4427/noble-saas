'use client'
// Spec 006 stage A · "Get the app" at the end of the salon page (a separate component next to SalonClient, which is
// not changed). Rendered only when CLIENT_APP_STORE_LINKS is on and a store URL is set (decided on the server).
// iOS passes nothing through the App Store, so the button first copies the salon link; the app's first screen
// offers "Paste link". Android hands the salon over with the Play install referrer.
import { useEffect, useState } from 'react'
import { playUrlWithReferrer } from '@/lib/app-links'
import { BTN_MD, BTN_SECONDARY, FOCUS } from '@/components/ui'

export type Platform = 'ios' | 'android' | 'other'

export function platformOf(ua: string, maxTouchPoints = 0): Platform {
  if (/android/i.test(ua)) return 'android'
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && maxTouchPoints > 1)) return 'ios' // iPadOS reports a Mac
  return 'other'
}

type Lang = 'en' | 'es'
const T = {
  en: { title: 'Book faster next time', sub: 'Get the noblelink app: your barbershop, your barber and your visits in one place.', cta: 'Get the app', copied: 'Salon link copied. In the app, tap “Paste link”.' },
  es: { title: 'Reserva más rápido la próxima vez', sub: 'Descarga la app noblelink: tu barbería, tu barbero y tus citas en un solo lugar.', cta: 'Descargar la app', copied: 'Enlace del salón copiado. En la app, toca “Pegar enlace”.' },
} as const

export default function GetTheAppButton({ slug, link, ios, android }: { slug: string; link: string; ios: string | null; android: string | null }) {
  const [platform, setPlatform] = useState<Platform>('other')
  const [lang, setLang] = useState<Lang>('en')
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    setPlatform(platformOf(navigator.userAgent, navigator.maxTouchPoints))
    if (/^es\b/i.test(navigator.language)) setLang('es')
  }, [])
  const t = T[lang]
  const playLink = android ? playUrlWithReferrer(android, slug) : null

  async function openIos() {
    if (!ios) return
    try { await navigator.clipboard.writeText(link); setCopied(true) } catch { /* the app also takes the QR or the salon code */ }
    window.location.href = ios
  }

  // Same classes as the salon page's primary button (SalonClient S_BTN_PRIMARY, not exported) and the design-system
  // secondary button, so the band looks like the rest of the page in the salon's accent.
  const primary = `inline-flex h-[52px] w-full max-w-xs items-center justify-center gap-2 rounded-control text-[15px] font-semibold bg-salon-accent text-salon-on-accent hover:bg-salon-accent-hover transition-[background-color,transform] duration-150 active:scale-[0.98] ${FOCUS}`
  const secondary = `${BTN_SECONDARY} ${BTN_MD}`

  let actions: React.ReactNode = null
  if (platform === 'ios' && ios) actions = <button type="button" onClick={openIos} className={primary}>{t.cta}</button>
  else if (platform === 'android' && playLink) actions = <a href={playLink} className={primary}>{t.cta}</a>
  else if (platform === 'other') actions = (
    <div className="flex flex-wrap justify-center gap-3">
      {ios && <a href={ios} target="_blank" rel="noopener noreferrer" className={secondary}>App Store</a>}
      {playLink && <a href={playLink} target="_blank" rel="noopener noreferrer" className={secondary}>Google Play</a>}
    </div>
  )
  if (!actions) return null

  return (
    <section aria-label={t.title} className="bg-surface border-t border-border px-5 py-8 lg:py-10">
      <div className="mx-auto max-w-md text-center flex flex-col items-center gap-3">
        <h2 className="text-base font-semibold text-ink">{t.title}</h2>
        <p className="text-sm text-ink-secondary">{t.sub}</p>
        {actions}
        {copied && <p role="status" className="text-xs text-ink-muted">{t.copied}</p>}
      </div>
    </section>
  )
}
