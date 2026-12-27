// Slugs that would collide with app routes (noblelink.app/<slug> redirects to /salon/<slug>)
// or look official. Keep in sync with top-level folders in src/app. Shared by the web and the business app.
export const RESERVED_SLUGS = new Set([
  '.well-known', 'account', 'analytics', 'api', 'auth', 'b', 'billing', 'dashboard', 'demo-booking', 'fieldmark', 'forgot-password',
  'legal', 'lexora', 'login', 'onboarding', 'pricing', 'promo', 'reset-password', 'salon', 'signup',
  'sms-consent', 'verify-email',
  'admin', 'app', 'www', 'noble', 'support', 'help', 'about', 'contact', 'privacy', 'terms',
  'sitemap.xml', 'robots.txt', 'static', '_next',
])

export function isReservedSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(slug.trim().toLowerCase())
}
