import type { MetadataRoute } from 'next'

const BASE = process.env.NEXT_PUBLIC_APP_URL || 'https://www.noblelink.app'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/dashboard', '/analytics', '/billing', '/onboarding', '/verify-email',
                 '/reset-password', '/forgot-password', '/auth/', '/b/'],
    }],
    sitemap: `${BASE}/sitemap.xml`,
  }
}
