import { redirect } from 'next/navigation'
import { supabaseAdmin as supabase } from '@/lib/supabase-server'

// Reserved paths that should NOT be treated as salon slugs
const RESERVED = new Set([
  'dashboard', 'onboarding', 'signup', 'login', 'billing',
  'pricing', 'legal', 'salon', 'api', 'analytics',
])

export default async function SlugPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params

  if (RESERVED.has(slug)) redirect('/')

  const { data: org } = await supabase
    .from('organizations')
    .select('slug')
    .eq('slug', slug)
    .single()

  if (!org) redirect('/')

  redirect(`/salon/${slug}`)
}
