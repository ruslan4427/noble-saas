import type { MetadataRoute } from 'next'
import { supabaseAdmin } from '@/lib/supabase-server'

const BASE = process.env.NEXT_PUBLIC_APP_URL || 'https://www.noblelink.app'

export const revalidate = 3600 // regenerate at most hourly

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = [
    { url: `${BASE}/`, changeFrequency: 'weekly', priority: 1 },
    { url: `${BASE}/pricing`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${BASE}/signup`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${BASE}/legal/privacy`, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${BASE}/legal/terms`, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${BASE}/account/delete`, changeFrequency: 'yearly', priority: 0.1 },
  ]
  try {
    // Only the slug (public: it is the page URL). Without server env (CI build) this is skipped.
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return pages
    const { data } = await supabaseAdmin.from('organizations').select('slug, updated_at').not('slug', 'is', null)
    for (const o of data ?? []) {
      pages.push({
        url: `${BASE}/salon/${encodeURIComponent(o.slug)}`,
        lastModified: o.updated_at ? new Date(o.updated_at) : undefined,
        changeFrequency: 'weekly',
        priority: 0.7,
      })
    }
  } catch { /* sitemap must never break the build or the site */ }
  return pages
}
