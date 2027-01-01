'use client'
export const dynamic = 'force-dynamic'
import { useState, useEffect, Suspense } from 'react'
import { createClient } from '@/lib/supabase'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import LangToggle, { type Lang } from '@/components/LangToggle'
import Logo from '@/components/Logo'
import { isEmailNotConfirmed } from '@shared/auth-errors'

const T = {
  en: {
    sub: 'Sign in to your account',
    email: 'Email', password: 'Password',
    forgot: 'Forgot password?',
    submit: 'Sign in →', loading: 'Signing in...',
    noAccount: 'No account?', trial: 'Start free trial',
    unconfirmed: 'This email is not confirmed yet. Finish signing up: start the free trial again with the same email and we will send a new code.',
  },
  es: {
    sub: 'Inicia sesión en tu cuenta',
    email: 'Correo', password: 'Contraseña',
    forgot: '¿Olvidaste tu contraseña?',
    submit: 'Iniciar sesión →', loading: 'Iniciando sesión...',
    noAccount: '¿Sin cuenta?', trial: 'Prueba gratis',
    unconfirmed: 'Este correo aún no está confirmado. Termina el registro: empieza la prueba gratis otra vez con el mismo correo y te enviaremos un código nuevo.',
  },
}

function NoticeBar() {
  const searchParams = useSearchParams()
  const notice = searchParams.get('notice') === 'already_registered'
    ? 'A salon is already registered with this email. Sign in to access your account.'
    : null
  const errorParam = searchParams.get('error')
  const errorMsg = errorParam === 'verification_failed'
    ? 'Email verification failed. Please try signing in or request a new link.'
    : null
  if (!notice && !errorMsg) return null
  if (errorMsg) return (
    <div className="bg-danger-soft border border-danger/30 text-danger text-sm px-3 py-2 rounded-control">
      {errorMsg}
    </div>
  )
  return (
    <div className="bg-accent-soft border border-border text-accent-ink text-sm px-3 py-2 rounded-control">
      {notice}
    </div>
  )
}

function LoginForm({ lang }: { lang: Lang }) {
  const t = T[lang]
  const [email, setEmail]     = useState('')
  const [password, setPassword] = useState('')
  const [error, setError]     = useState('')
  const [loading, setLoading] = useState(false)
  const router  = useRouter()
  const supabase = createClient()

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true); setError('')
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) { setError(isEmailNotConfirmed(error) ? t.unconfirmed : error.message); setLoading(false); return }
    if (!data.user?.email_confirmed_at) { router.push('/verify-email'); return }
    const { data: orgData } = await supabase.from('organizations').select('id').eq('owner_id', data.user.id).maybeSingle()
    router.push(orgData ? '/dashboard' : '/onboarding')
  }

  return (
    <form onSubmit={handleLogin} className="bg-surface border border-border rounded-card p-6 space-y-4">
      <Suspense fallback={null}>
        <NoticeBar />
      </Suspense>
      {error && <div className="bg-danger-soft border border-danger/30 text-danger text-sm px-3 py-2 rounded-control">{error}</div>}
      <div>
        <label className="text-sm text-ink-secondary mb-1 block">{t.email}</label>
        <input type="email" value={email} onChange={e => setEmail(e.target.value)}
          className="w-full bg-surface border border-border-control rounded-control px-3 py-2 text-ink text-[15px] hover:border-ink-secondary focus:border-focus-ring focus:outline-2 focus:outline-offset-1 focus:outline-focus-ring min-h-[44px]"
          placeholder="you@example.com" required />
      </div>
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-sm text-ink-secondary">{t.password}</label>
          <Link href="/forgot-password" className="text-xs text-accent-ink hover:underline">{t.forgot}</Link>
        </div>
        <input type="password" value={password} onChange={e => setPassword(e.target.value)}
          className="w-full bg-surface border border-border-control rounded-control px-3 py-2 text-ink text-[15px] hover:border-ink-secondary focus:border-focus-ring focus:outline-2 focus:outline-offset-1 focus:outline-focus-ring min-h-[44px]"
          placeholder="••••••••" required />
      </div>
      <button type="submit" disabled={loading}
        className="w-full bg-accent text-on-accent font-bold py-2 rounded-control hover:bg-accent-hover transition disabled:bg-surface-muted disabled:text-ink-muted disabled:cursor-not-allowed">
        {loading ? t.loading : t.submit}
      </button>
    </form>
  )
}

export default function Login() {
  const [lang, setLang] = useState<Lang>('en')
  const t = T[lang]

  return (
    <main className="min-h-screen bg-bg flex items-center justify-center px-4">
      <LangToggle lang={lang} onChange={setLang} fixed tone="light" />
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center" aria-label="noblelink — home"><Logo height={30} title="" tone="light" /></Link>
          <p className="text-ink-secondary text-sm mt-2">{t.sub}</p>
        </div>
        <LoginForm lang={lang} />
        <p className="text-center text-ink-muted text-sm mt-4">
          {t.noAccount} <Link href="/signup" className="text-accent-ink hover:underline">{t.trial}</Link>
        </p>
      </div>
    </main>
  )
}
