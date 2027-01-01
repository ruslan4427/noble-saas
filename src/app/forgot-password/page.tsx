'use client'
export const dynamic = 'force-dynamic'
import { useState } from 'react'
import Link from 'next/link'
import LangToggle, { type Lang } from '@/components/LangToggle'
import Logo from '@/components/Logo'

const T = {
  en: {
    sub: 'Reset your password',
    hint: "Enter your email and we'll send you a reset link.",
    email: 'Email', send: 'Send reset link →', sending: 'Sending...',
    back: '← Back to sign in',
    doneTitle: 'Check your email',
    doneMsg: (email: string) => `If an account exists for ${email}, we sent a reset link. Check your inbox and spam folder.`,
  },
  es: {
    sub: 'Restablecer contraseña',
    hint: 'Ingresa tu correo y te enviaremos un enlace para restablecer tu contraseña.',
    email: 'Correo', send: 'Enviar enlace →', sending: 'Enviando...',
    back: '← Volver al inicio de sesión',
    doneTitle: 'Revisa tu correo',
    doneMsg: (email: string) => `Si existe una cuenta para ${email}, enviamos un enlace de restablecimiento. Revisa tu bandeja y spam.`,
  },
}

export default function ForgotPassword() {
  const [lang, setLang] = useState<Lang>('en')
  const t = T[lang]
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true); setError('')
    const res = await fetch('/api/auth/send-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    })
    const json = await res.json()
    setLoading(false)
    if (!res.ok && json.error) { setError(json.error); return }
    setSent(true)
  }

  return (
    <main className="min-h-screen bg-bg flex items-center justify-center px-4">
      <LangToggle lang={lang} onChange={setLang} fixed tone="light" />
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center" aria-label="noblelink — home"><Logo height={30} title="" tone="light" /></Link>
          <p className="text-ink-secondary text-sm mt-2">{t.sub}</p>
        </div>
        {sent ? (
          <div className="bg-surface border border-border rounded-card p-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-accent-soft border border-border flex items-center justify-center mx-auto">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--nb-accent-ink)" strokeWidth="1.5">
                <rect x="2" y="4" width="20" height="16" rx="2"/><path d="m2 7 10 7 10-7"/>
              </svg>
            </div>
            <h2 className="text-ink font-bold text-lg">{t.doneTitle}</h2>
            <p className="text-ink-muted text-sm">{t.doneMsg(email)}</p>
            <Link href="/login" className="block text-accent-ink hover:underline text-sm">{t.back}</Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="bg-surface border border-border rounded-card p-6 space-y-4">
            {error && <div className="bg-danger-soft border border-danger/30 text-danger text-sm px-3 py-2 rounded-control">{error}</div>}
            <p className="text-ink-secondary text-sm">{t.hint}</p>
            <div>
              <label htmlFor="fp-email" className="text-sm text-ink-secondary mb-1 block">{t.email}</label>
              <input id="fp-email" type="email" value={email} onChange={e => setEmail(e.target.value)}
                autoComplete="email" required
                className="w-full bg-surface border border-border-control rounded-control px-3 py-3 text-ink text-[15px] hover:border-ink-secondary focus:border-focus-ring focus:outline-2 focus:outline-offset-1 focus:outline-focus-ring min-h-[44px]"
                placeholder="you@example.com" />
            </div>
            <button type="submit" disabled={loading}
              className="w-full bg-accent text-on-accent font-bold py-3 rounded-control hover:bg-accent-hover transition disabled:bg-surface-muted disabled:text-ink-muted disabled:cursor-not-allowed min-h-[44px]">
              {loading ? t.sending : t.send}
            </button>
            <p className="text-center">
              <Link href="/login" className="text-ink-muted hover:text-ink text-sm transition">{t.back}</Link>
            </p>
          </form>
        )}
      </div>
    </main>
  )
}
