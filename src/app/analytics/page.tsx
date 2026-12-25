'use client'
export const dynamic = 'force-dynamic'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import TrialBanner from '@/components/TrialBanner'
import LangToggle, { type Lang } from '@/components/LangToggle'
import { BarChart3 } from 'lucide-react'
import Logo from '@/components/Logo'

interface Org { id: string; name: string; plan_id: string }

const T = {
  en: {
    loading: 'Loading...', back: '← Dashboard', title: 'Analytics',
    noAccessTitle: 'Analytics is a Pro feature',
    noAccessSub: 'Upgrade to Pro or Business to access detailed analytics.',
    upgrade: 'Upgrade to Pro →',
    stats: ['Total bookings', 'This month', 'Revenue est.', 'Avg booking value'],
    vsLastMonth: 'vs last month',
    bookingsMonth: 'Bookings this month',
  },
  es: {
    loading: 'Cargando...', back: '← Panel', title: 'Analíticas',
    noAccessTitle: 'Las analíticas son una función Pro',
    noAccessSub: 'Mejora a Pro o Business para acceder a analíticas detalladas.',
    upgrade: 'Mejorar a Pro →',
    stats: ['Total de reservas', 'Este mes', 'Ingresos est.', 'Valor promedio'],
    vsLastMonth: 'vs mes anterior',
    bookingsMonth: 'Reservas este mes',
  },
}

export default function Analytics() {
  const [lang, setLang] = useState<Lang>('en')
  const t = T[lang]
  const [org, setOrg] = useState<Org | null>(null)
  const [loading, setLoading] = useState(true)
  const [hasAccess, setHasAccess] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/login'); return }
      const { data: orgData } = await supabase.from('organizations').select('*').eq('owner_id', user.id).single()
      if (!orgData) { router.push('/onboarding'); return }
      setOrg(orgData)
      setHasAccess(['pro', 'business'].includes(orgData.plan_id))
      setLoading(false)
    }
    load()
  }, [])

  if (loading) return (
    <main className="min-h-screen bg-bg flex items-center justify-center">
      <div className="text-accent-ink tracking-[-0.02em] text-lg">{t.loading}</div>
    </main>
  )

  const statValues = ['142', '38', '$2,840', '$74']
  const statChanges = ['+12%', '+8%', '+15%', '']

  return (
    <main className="min-h-screen bg-bg text-ink">
      <TrialBanner />
      <nav className="flex items-center justify-between px-6 py-4 border-b border-border sticky top-0 bg-surface/95 backdrop-blur z-50">
        <div className="flex items-center gap-3">
          <Logo height={22} tone="light" />
          <span className="text-ink-muted">|</span>
          <span className="text-ink-secondary text-sm">{t.title}</span>
        </div>
        <div className="flex items-center gap-4">
          <LangToggle lang={lang} onChange={setLang} tone="light" />
          <Link href="/dashboard" className="text-sm text-ink-secondary hover:text-ink transition">{t.back}</Link>
        </div>
      </nav>
      <div className="max-w-5xl mx-auto px-6 py-8">
        {!hasAccess ? (
          <div className="text-center py-20">
            <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-full bg-accent-soft text-accent-ink" aria-hidden="true"><BarChart3 size={22} strokeWidth={1.75} /></div>
            <h2 className="text-2xl tracking-[-0.02em] font-bold mb-3">{t.noAccessTitle}</h2>
            <p className="text-ink-secondary mb-8">{t.noAccessSub}</p>
            <Link href="/billing" className="bg-accent text-on-accent font-bold px-8 py-3 rounded-control hover:bg-accent-hover transition">
              {t.upgrade}
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            <h1 className="text-2xl tracking-[-0.02em] font-bold">{t.title} — {org?.name}</h1>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {t.stats.map((label, i) => (
                <div key={label} className="bg-surface border border-border rounded-card p-4">
                  <div className="text-ink-muted text-xs mb-1">{label}</div>
                  <div className="text-2xl font-bold text-ink">{statValues[i]}</div>
                  {statChanges[i] && <div className="text-success text-xs mt-1">{statChanges[i]} {t.vsLastMonth}</div>}
                </div>
              ))}
            </div>
            <div className="bg-surface border border-border rounded-card p-6">
              <h2 className="font-semibold mb-4">{t.bookingsMonth}</h2>
              <div className="flex items-end gap-1 h-32">
                {[12,18,8,22,15,28,20,14,25,18,30,22,16,24,19,28,21,15,26,18,22,30,25,20,18,24,28,22,16,38].map((val, i) => (
                  <div key={i} className="flex-1 bg-accent-mark rounded-t hover:bg-accent-hover transition-colors"
                    style={{ height: `${(val / 38) * 100}%` }} title={`Day ${i+1}: ${val}`} />
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  )
}
