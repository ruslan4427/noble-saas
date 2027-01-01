import { storeLinks } from '@/lib/app-links'

// "Get the Noble app" under a booking. Renders nothing until a store URL is set (NEXT_PUBLIC_*, inlined at build).
export default function GetTheApp({ className = '' }: { className?: string }) {
  const { ios, android } = storeLinks()
  if (!ios && !android) return null
  const link = 'inline-flex min-h-11 items-center font-semibold text-ink underline underline-offset-2 hover:text-ink-secondary'
  return (
    <p className={`text-sm text-ink-secondary ${className}`}>
      Get the noblelink app to see all your bookings in one place:{' '}
      {ios && <a className={link} href={ios} target="_blank" rel="noopener noreferrer">App Store</a>}
      {ios && android && <span aria-hidden="true"> · </span>}
      {android && <a className={link} href={android} target="_blank" rel="noopener noreferrer">Google Play</a>}
    </p>
  )
}
