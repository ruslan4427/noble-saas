'use client'
export const dynamic = 'force-dynamic'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import LangToggle, { type Lang } from '@/components/LangToggle'
import Logo from '@/components/Logo'

const T = {
  en: {
    title: 'Check your email',
    sent: (email: string) => <>We sent a verification link to{' '}<span className="text-ink font-medium">{email}</span></>,
    body: "Click the link in the email to verify your account. Check your spam folder if you don't see it.",
    resend: 'Resend verification email',
    resendIn: (s: number) => `Resend in ${s}s`,
    back: 'Back to login',
    auto: 'This page checks automatically — no need to refresh',
    emailSent: 'Verification email sent!',
  },
  es: {
    title: 'Revisa tu correo',
    sent: (email: string) => <>Enviamos un enlace de verificación a{' '}<span className="text-ink font-medium">{email}</span></>,
    body: 'Haz clic en el enlace del correo para verificar tu cuenta. Revisa tu carpeta de spam si no lo ves.',
    resend: 'Reenviar correo de verificación',
    resendIn: (s: number) => `Reenviar en ${s}s`,
    back: 'Volver al inicio de sesión',
    auto: 'Esta página se actualiza automáticamente',
    emailSent: '¡Correo de verificación enviado!',
  },
}

export default function VerifyEmail() {
  const [lang, setLang] = useState<Lang>('en')
  const t = T[lang]
  const [email, setEmail] = useState('')
  const [cooldown, setCooldown] = useState(0)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(true)
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) { router.replace('/login'); return }
      if (user.email_confirmed_at) { router.replace('/dashboard'); return }
      setEmail(user.email || '')
      setChecking(false)
    })
  }, [])

  useEffect(() => {
    if (checking) return
    const id = setInterval(async () => {
      await supabase.auth.refreshSession()
      const { data: { user } } = await supabase.auth.getUser()
      if (user?.email_confirmed_at) router.replace('/dashboard')
    }, 3000)
    return () => clearInterval(id)
  }, [checking])

  useEffect(() => {
    if (!cooldown) return
    const timer = setTimeout(() => setCooldown(c => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  async function handleResend() {
    if (!email || cooldown > 0) return
    setError('')
    const { error } = await supabase.auth.resend({ type: 'signup', email })
    if (error) { setError(error.message); return }
    setSent(true); setCooldown(60)
  }

  async function handleBack() { await supabase.auth.signOut(); router.push('/login') }

  if (checking) return (
    <main className="min-h-screen bg-bg flex items-center justify-center">
      <svg className="animate-spin w-6 h-6 text-accent-ink" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeDasharray="30 70"/>
      </svg>
    </main>
  )

  return (
    <main className="min-h-screen bg-bg flex items-center justify-center px-4">
      <LangToggle lang={lang} onChange={setLang} fixed tone="light" />
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center" aria-label="noblelink — home"><Logo height={30} title="" tone="light" /></Link>
        </div>
        <div className="text-center mb-6">
          <div className="w-16 h-16 rounded-full bg-accent-soft border border-border flex items-center justify-center mx-auto mb-4">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--nb-accent-ink)" strokeWidth="1.5">
              <rect x="2" y="4" width="20" height="16" rx="2"/><path d="m2 7 10 7 10-7"/>
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-ink mb-2">{t.title}</h1>
          {email && <p className="text-ink-secondary text-sm">{t.sent(email)}</p>}
        </div>
        <div className="bg-surface border border-border rounded-card p-6 space-y-4">
          {sent && <div className="bg-success-soft border border-success/30 text-success text-sm px-3 py-2 rounded-control flex items-center gap-2">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>
            {t.emailSent}
          </div>}
          {error && <div className="bg-danger-soft border border-danger/30 text-danger text-sm px-3 py-2 rounded-control">{error}</div>}
          <p className="text-ink-muted text-sm text-center">{t.body}</p>
          <button onClick={handleResend} disabled={cooldown > 0 || !email}
            className="w-full bg-accent text-on-accent font-bold py-3 rounded-control hover:bg-accent-hover transition disabled:bg-surface-muted disabled:text-ink-muted disabled:cursor-not-allowed min-h-[44px] text-sm">
            {cooldown > 0 ? t.resendIn(cooldown) : t.resend}
          </button>
          <div className="flex items-center gap-3 text-ink-muted text-xs">
            <div className="flex-1 h-px bg-surface"/><span>or</span><div className="flex-1 h-px bg-surface"/>
          </div>
          <button onClick={handleBack}
            className="w-full border border-border text-ink-muted hover:text-ink hover:border-ink-muted text-sm py-2.5 rounded-control transition min-h-[44px]">
            {t.back}
          </button>
        </div>
        <p className="text-ink-muted text-xs text-center mt-4">{t.auto}</p>
      </div>
    </main>
  )
}
