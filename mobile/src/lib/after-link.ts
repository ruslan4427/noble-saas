import type { useRouter } from 'expo-router'
import { rememberLink } from '@/lib/pending-link'

/** After a salon is linked: open it, signing in first when needed (the sign-in flow returns to it). */
export function openLinkedSalon(router: ReturnType<typeof useRouter>, slug: string, signedIn: boolean) {
  const path = `/salon/${slug}`
  if (signedIn) router.replace({ pathname: '/salon/[slug]', params: { slug } })
  else { rememberLink(path); router.replace('/sign-in') }
}
