import Link from 'next/link'
import Logo from '@/components/Logo'

export default function Legal() {
  return (
    <main className="min-h-screen bg-bg text-ink">
      <nav className="flex h-16 items-center justify-between border-b border-border bg-surface px-6">
        <Link href="/" className="inline-flex items-center" aria-label="Noble — home"><Logo height={26} title="" tone="light" /></Link>
      </nav>
      <div className="max-w-2xl mx-auto px-6 py-12">
        <h1 className="text-[36px] leading-[42px] font-semibold tracking-[-0.03em] mb-8">Legal</h1>
        <div className="space-y-4">
          {[
            { href: '/legal/privacy', title: 'Privacy Policy', desc: 'How we collect and use your data' },
            { href: '/legal/terms', title: 'Terms of Service', desc: 'Rules and conditions of using Noble' },
            { href: '/legal/refund', title: 'Refund Policy', desc: 'Our refund and cancellation policy' },
            { href: '/legal/sms-consent', title: 'SMS Consent Policy', desc: 'TCPA compliance and SMS opt-in' },
          ].map(item => (
            <Link key={item.href} href={item.href}
              className="block rounded-card border border-border bg-surface p-5 transition-colors hover:border-border-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring">
              <div className="font-semibold mb-1">{item.title}</div>
              <div className="text-ink-secondary text-sm">{item.desc}</div>
            </Link>
          ))}
        </div>
      </div>
    </main>
  )
}
