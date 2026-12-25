import { redirect } from 'next/navigation'
import { supabaseAdmin as supabase } from '@/lib/supabase-server'

import { isReservedSlug } from '@/lib/slugs'

export default async function SlugPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params

  if (isReservedSlug(slug)) redirect('/')

  const { data: org } = await supabase
    .from('organizations')
    .select('slug')
    .eq('slug', slug)
    .single()

  if (!org) redirect('/')

  redirect(`/salon/${slug}`)
}
