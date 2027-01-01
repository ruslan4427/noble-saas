'use client'
export const dynamic = 'force-dynamic'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import TimePicker from '@/components/TimePicker'
import LangToggle, { type Lang } from '@/components/LangToggle'
import { isReservedSlug } from '@/lib/slugs'
import { Store } from 'lucide-react'
import Logo from '@/components/Logo'
import Link from 'next/link'
import { ownerFetch } from '@/components/aiLooksApi'
import { AI_OWNER_TERMS_VERSION } from '@/lib/ai-looks/config'
import { sendFunnelEvent } from '@/lib/funnel'

const CATEGORIES_EN = ['Barbershop', 'Hair salon', 'Nail salon', 'Spa & wellness', 'Tattoo studio', 'Other']
const CATEGORIES_ES = ['Barbería', 'Salón de cabello', 'Salón de uñas', 'Spa & bienestar', 'Estudio de tatuajes', 'Otro']

const TIMEZONES = [
  'America/New_York', 'America/Chicago', 'America/Denver',
  'America/Los_Angeles', 'America/Phoenix', 'America/Anchorage', 'Pacific/Honolulu',
]
class SlugError extends Error {}

// Spec 009: the browser's zone when it is one we list, else New York. One tap to change.
function defaultTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    return TIMEZONES.includes(tz) ? tz : 'America/New_York'
  } catch { return 'America/New_York' }
}

const TZ_LABELS: Record<string, string> = {
  'America/New_York': 'New York (ET)', 'America/Chicago': 'Chicago (CT)',
  'America/Denver': 'Denver (MT)', 'America/Los_Angeles': 'Los Angeles (PT)',
  'America/Phoenix': 'Phoenix (AZ)', 'America/Anchorage': 'Anchorage (AKT)',
  'Pacific/Honolulu': 'Honolulu (HT)',
}

const T = {
  en: {
    stepOf: (s: number, total: number) => `Set up your salon — step ${s} of ${total}`,
    // Spec 009: 3 steps. The owner's name comes from sign-up; type and timezone are pre-filled.
    steps: ['Your salon', 'Hours', 'Preview'],
    salonName: 'Salon name', salonPh: 'Your Barbershop',
    bookingUrl: 'Your booking URL',
    category: 'Category',
    timezone: 'Timezone',
    opensAt: 'Opens at', closesAt: 'Closes at',
    hoursNote: 'You can change hours and per-staff schedules later in the dashboard.',
    trialNote: 'Your 14-day free trial starts now.',
    termsLead: 'By launching your salon you agree to our', termsLink: 'Terms', termsAi: ', including the AI hairstyle consultant terms. The consultant is on for your clients; you can turn it off in Settings.',
    back: '← Back', next: 'Continue →', finish: 'Launch my salon →', finishing: 'Creating...',
    preview: (name: string, cat: string, tz: string, open: string, close: string) => ({
      name, cat, tz: TZ_LABELS[tz] ?? tz, hours: `${open} – ${close}`, manager: 'Manager',
    }),
  },
  es: {
    stepOf: (s: number, total: number) => `Configura tu salón — paso ${s} de ${total}`,
    steps: ['Tu salón', 'Horario', 'Vista previa'],
    salonName: 'Nombre del salón', salonPh: 'Mi Barbería',
    bookingUrl: 'Tu URL de reservas',
    category: 'Categoría',
    timezone: 'Zona horaria',
    opensAt: 'Abre a las', closesAt: 'Cierra a las',
    hoursNote: 'Puedes cambiar el horario y el de cada empleado más tarde en el panel.',
    trialNote: 'Tu prueba gratuita de 14 días comienza ahora.',
    termsLead: 'Al lanzar tu salón aceptas nuestros', termsLink: 'Términos', termsAi: ', incluidos los términos del asesor de peinado con IA. El asesor está activo para tus clientes; puedes desactivarlo en Ajustes.',
    back: '← Atrás', next: 'Continuar →', finish: 'Lanzar mi salón →', finishing: 'Creando...',
    preview: (name: string, cat: string, tz: string, open: string, close: string) => ({
      name, cat, tz: TZ_LABELS[tz] ?? tz, hours: `${open} – ${close}`, manager: 'Manager',
    }),
  },
}

export default function Onboarding() {
  const [lang, setLang] = useState<Lang>('en')
  const t = T[lang]
  const [step, setStep] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const router = useRouter()
  const supabase = createClient()

  // The timezone is first shown on step 2, so the browser's value never differs from the server render on screen.
  const [data, setData] = useState(() => ({
    name: '', slug: '', category: '',
    timezone: typeof window === 'undefined' ? 'America/New_York' : defaultTimezone(),
    ownerName: '', open: '09:00', close: '19:00',
  }))

  const categories = lang === 'es' ? CATEGORIES_ES : CATEGORIES_EN
  // Spec 009: type defaults to the first one (Barbershop) until the owner picks another.
  const category = data.category || categories[0]

  useEffect(() => {
    // Spec 009: the name typed at sign-up is the owner's name; it is not asked again.
    supabase.auth.getUser().then(({ data: { user } }) => {
      const full = typeof user?.user_metadata?.full_name === 'string' ? user.user_metadata.full_name.trim() : ''
      if (full) setData(d => ({ ...d, ownerName: full }))
    }).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { sendFunnelEvent(`onboarding_step_${step + 1}` as 'onboarding_step_1') }, [step])

  function update(field: string, value: string) {
    setData(d => ({ ...d, [field]: value }))
    if (field === 'name') {
      const slug = value.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 24)
      setData(d => ({ ...d, name: value, slug }))
    }
  }

  async function handleFinish() {
    setLoading(true); setError('')
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/login'); return }
      if (!user.email_confirmed_at) { router.push('/verify-email'); return }
      // Guard: if org already exists for this user, skip insert and go to dashboard.
      const { data: existing } = await supabase
        .from('organizations').select('id').eq('owner_id', user.id).maybeSingle()
      if (existing) { router.push('/dashboard'); return }
      if (isReservedSlug(data.slug)) throw new SlugError('This link is not available. Please choose another one.')

      const { error: orgError } = await supabase.from('organizations').insert({
        slug: data.slug, name: data.name, owner_id: user.id,
        timezone: data.timezone, business_category: category,
        owner_name: data.ownerName.trim() || null,
        work_start: data.open, work_end: data.close,
      })
      if (orgError) throw orgError.code === '23505' ? new SlugError('This link is already taken. Please choose another one.') : orgError
      const { data: org } = await supabase.from('organizations').select('id').eq('slug', data.slug).single()
      if (org) {
        // Spec 003 A2: the AI consultant is on for new salons; the owner accepted its terms with the
        // general Terms on this screen. Server checks owner + version; best effort (404 while the feature is off).
        await ownerFetch('/api/ai-looks/owner', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ org_id: org.id, enabled: true, accept_terms_version: AI_OWNER_TERMS_VERSION }) }).catch(() => {})
        await supabase.from('onboarding_progress').update({
          step_salon_name: true, step_category: true, step_timezone: true,
          step_first_staff: true, step_working_hours: true, step_preview: true,
          completed_at: new Date().toISOString(),
        }).eq('org_id', org.id)
      }
      router.push('/dashboard')
    } catch (e: unknown) {
      sendFunnelEvent('signup_error', e instanceof SlugError ? 'slug_taken' : 'onboarding_failed') // spec 009
      setError(e instanceof Error || (e && typeof e === 'object' && 'message' in e) ? String((e as { message: unknown }).message) : 'Something went wrong')
      setLoading(false)
    }
  }

  const canNext = () => {
    if (step === 0) return data.name.trim().length >= 2 && data.slug.length >= 2
    return true
  }

  const pv = t.preview(data.name, category, data.timezone, data.open, data.close)

  return (
    <main className="min-h-screen bg-bg flex items-center justify-center px-4">
      <LangToggle lang={lang} onChange={setLang} fixed tone="light" />
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-2"><Logo height={30} tone="light" /></div>
          <p className="text-ink-secondary text-sm">{t.stepOf(step + 1, t.steps.length)}</p>
        </div>

        <div className="flex gap-1 mb-8">
          {t.steps.map((_, i) => (
            <div key={i} className={`flex-1 h-1 rounded-full transition-all ${i <= step ? 'bg-accent' : 'bg-surface'}`} />
          ))}
        </div>

        <div className="bg-surface border border-border rounded-card p-6">
          <h2 className="text-lg font-semibold text-ink mb-1">{t.steps[step]}</h2>
          {error && <div className="bg-danger-soft border border-danger/30 text-danger text-sm px-3 py-2 rounded-control mb-4">{error}</div>}

          {step === 0 && (
            <div className="space-y-4 mt-4">
              <div>
                <label className="text-sm text-ink-secondary mb-1 block">{t.salonName}</label>
                <input value={data.name} onChange={e => update('name', e.target.value)}
                  className="w-full bg-surface border border-border-control rounded-control px-3 py-2 min-h-[44px] text-ink text-[15px] hover:border-ink-secondary focus:border-focus-ring focus:outline-2 focus:outline-offset-1 focus:outline-focus-ring"
                  placeholder={t.salonPh} />
              </div>
              <div>
                <label className="text-sm text-ink-secondary mb-1 block">{t.bookingUrl}</label>
                <div className="flex items-center bg-surface border border-border-control rounded-control overflow-hidden">
                  <span className="text-ink-muted text-xs sm:text-sm px-2 sm:px-3 py-2 border-r border-border-control whitespace-nowrap">noblelink.app/salon/</span>
                  <input value={data.slug} onChange={e => update('slug', e.target.value)}
                    className="flex-1 min-w-0 bg-transparent px-2 sm:px-3 py-2 text-ink text-sm outline-none font-mono"
                    placeholder="my-salon" />
                </div>
              </div>
              <div>
                <span className="text-sm text-ink-secondary mb-1 block" id="ob-category">{t.category}</span>
                <div className="flex flex-wrap gap-2" role="group" aria-labelledby="ob-category">
                  {categories.map(cat => (
                    <button key={cat} type="button" onClick={() => update('category', cat)} aria-pressed={category === cat}
                      className={`px-3 min-h-[40px] rounded-full text-sm border transition ${category === cat ? 'border-accent-ink bg-accent-soft text-accent-ink' : 'border-border-control text-ink-secondary hover:border-ink-muted'}`}>
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4 mt-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm text-ink-secondary mb-2 block">{t.opensAt}</label>
                  <TimePicker value={data.open} onChange={v => update('open', v)} />
                </div>
                <div>
                  <label className="text-sm text-ink-secondary mb-2 block">{t.closesAt}</label>
                  <TimePicker value={data.close} onChange={v => update('close', v)} />
                </div>
              </div>
              <div>
                <label htmlFor="ob-timezone" className="text-sm text-ink-secondary mb-1 block">{t.timezone}</label>
                <select id="ob-timezone" value={data.timezone} onChange={e => update('timezone', e.target.value)}
                  className="w-full bg-surface border border-border-control rounded-control px-3 py-2 min-h-[44px] text-ink text-[16px] hover:border-ink-secondary focus:border-focus-ring focus:outline-2 focus:outline-offset-1 focus:outline-focus-ring">
                  {TIMEZONES.map(tz => <option key={tz} value={tz}>{TZ_LABELS[tz] ?? tz}</option>)}
                </select>
              </div>
              <p className="text-ink-muted text-xs">{t.hoursNote}</p>
            </div>
          )}

          {step === 2 && (
            <div className="text-center py-4 space-y-3 mt-2">
              <div className="mx-auto mb-2 grid h-12 w-12 place-items-center rounded-full bg-accent-soft text-accent-ink" aria-hidden="true"><Store size={20} strokeWidth={1.75} /></div>
              <div className="text-ink font-semibold text-lg">{pv.name}</div>
              <div className="text-ink-secondary text-sm">{pv.cat} · {pv.tz}</div>
              <div className="text-ink-secondary text-sm">{t.opensAt}: {pv.hours}</div>
              <div className="bg-accent-soft border border-border rounded-control px-3 py-2 text-accent-ink text-sm font-mono">
                noblelink.app/salon/{data.slug}
              </div>
              {data.ownerName && (
                <div className="flex items-center justify-center gap-2 text-ink-secondary text-sm">
                  <div className="w-6 h-6 rounded-full bg-accent flex items-center justify-center">
                    <span className="text-on-accent text-[10px] font-bold">{data.ownerName.trim().split(' ').map(n => n[0]).join('').slice(0,2).toUpperCase()}</span>
                  </div>
                  <span>{data.ownerName} · {pv.manager}</span>
                </div>
              )}
              <p className="text-ink-muted text-xs mt-2">{t.trialNote}</p>
            </div>
          )}
        </div>

        {step === t.steps.length - 1 && (
          <p className="mt-4 text-xs leading-5 text-ink-muted">
            {t.termsLead}{' '}<Link href="/legal/terms#ai-consultant" target="_blank" className="text-accent-ink hover:underline">{t.termsLink}</Link>{t.termsAi}
          </p>
        )}
        <div className="flex gap-3 mt-4">
          {step > 0 && (
            <button onClick={() => setStep(s => s - 1)}
              className="flex-1 border border-border-control text-ink-secondary py-2 rounded-control hover:border-ink-muted transition text-sm">
              {t.back}
            </button>
          )}
          {step < t.steps.length - 1 ? (
            <button onClick={() => setStep(s => s + 1)} disabled={!canNext()}
              className="flex-1 bg-accent text-on-accent font-bold py-2 rounded-control hover:bg-accent-hover transition disabled:bg-surface-muted disabled:text-ink-muted disabled:cursor-not-allowed text-sm">
              {t.next}
            </button>
          ) : (
            <button onClick={handleFinish} disabled={loading}
              className="flex-1 bg-accent text-on-accent font-bold py-2 rounded-control hover:bg-accent-hover transition disabled:bg-surface-muted disabled:text-ink-muted disabled:cursor-not-allowed text-sm">
              {loading ? t.finishing : t.finish}
            </button>
          )}
        </div>
      </div>
    </main>
  )
}
