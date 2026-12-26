'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import Link from 'next/link'
import { AlertCircle, Hourglass } from 'lucide-react'

export default function TrialBanner() {
  const [days, setDays] = useState<number | null>(null)
  const [status, setStatus] = useState<string>('')
  const supabase = createClient()

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data: org } = await supabase
        .from('organizations')
        .select('sub_status, trial_ends_at')
        .eq('owner_id', user.id)
        .single()
      if (!org) return
      setStatus(org.sub_status)
      if (org.sub_status === 'trialing' && org.trial_ends_at) {
        const diff = new Date(org.trial_ends_at).getTime() - Date.now()
        setDays(Math.max(0, Math.ceil(diff / 86400000)))
      }
    }
    load()
  }, [])

  if (status !== 'trialing' || days === null) return null
  const isUrgent = days <= 3

  return (
    // Banner (design system): full-width surface-inverse strip, key fact in the signal colour on
    // inverse (danger-on-inverse when the trial is about to end), one small primary action.
    <div className="w-full bg-surface-inverse px-4 py-2 flex items-center justify-between gap-3 text-sm text-ink-inverse">
      <div className="flex min-w-0 items-center gap-2">
        <span className={isUrgent ? 'text-danger-on-inverse' : 'text-accent-on-inverse'} aria-hidden="true">{isUrgent ? <AlertCircle size={16} strokeWidth={1.75} /> : <Hourglass size={16} strokeWidth={1.75} />}</span>
        <span className={`font-medium ${isUrgent ? 'text-danger-on-inverse' : 'text-accent-on-inverse'}`}>
          {days === 0 ? 'Your free trial expires today!' : `${days} day${days !== 1 ? 's' : ''} left in your free trial`}
        </span>
      </div>
      <Link href="/billing"
        className={`inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-slot px-3 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-on-inverse ${isUrgent ? 'bg-danger-fill text-on-danger hover:bg-danger-fill-hover' : 'bg-accent-on-inverse text-night-950 hover:bg-signal-300'}`}>
        Upgrade now →
      </Link>
    </div>
  )
}
