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
    <div className={`w-full px-4 py-2 flex items-center justify-between text-sm ${isUrgent ? 'bg-danger-soft border-b border-danger/30' : 'bg-accent-soft border-b border-border'}`}>
      <div className="flex items-center gap-2">
        <span className={isUrgent ? 'text-danger' : 'text-accent-ink'} aria-hidden="true">{isUrgent ? <AlertCircle size={16} strokeWidth={1.75} /> : <Hourglass size={16} strokeWidth={1.75} />}</span>
        <span className={isUrgent ? 'text-danger' : 'text-accent-ink'}>
          {days === 0 ? 'Your free trial expires today!' : `${days} day${days !== 1 ? 's' : ''} left in your free trial`}
        </span>
      </div>
      <Link href="/billing"
        className={`text-xs font-bold px-3 py-1 rounded-control transition ${isUrgent ? 'bg-danger-fill text-on-danger hover:bg-danger-fill-hover' : 'bg-accent text-on-accent hover:bg-accent-hover'}`}>
        Upgrade now →
      </Link>
    </div>
  )
}
