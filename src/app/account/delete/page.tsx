import Link from 'next/link'
import type { Metadata } from 'next'
import Logo from '@/components/Logo'

export const metadata: Metadata = {
  title: 'Delete your noblelink account — noblelink',
  description: 'How to delete your noblelink app account or your salon account, and what we delete.',
}

const EMAIL = 'support@noblelink.app'
const A = 'text-accent-ink underline underline-offset-2 hover:text-accent-ink-hover'

// Spec 006 · the account-deletion page Google Play and the App Store ask for (reachable without the app).
export default function DeleteAccount() {
  return (
    <main className="min-h-screen bg-bg text-ink">
      <nav className="flex h-16 items-center justify-between border-b border-border bg-surface px-6">
        <Link href="/" className="inline-flex items-center" aria-label="noblelink — home"><Logo height={26} title="" tone="light" /></Link>
        <Link href="/legal/privacy" className="text-sm text-ink-secondary hover:text-ink transition">Privacy</Link>
      </nav>
      <div className="max-w-2xl mx-auto px-6 py-12 space-y-6 text-sm leading-relaxed text-ink-secondary">
        <h1 className="text-[32px] leading-[38px] font-semibold tracking-[-0.03em] text-ink">Delete your noblelink app account</h1>
        <p>The first part is for clients who use the noblelink app to book at salons. Salon owners: see <a className={A} href="#salon-owners">Salon owners</a> below.</p>

        <section className="space-y-2">
          <h2 className="text-[17px] leading-6 font-semibold text-ink">In the app (fastest)</h2>
          <ol className="list-decimal pl-5 space-y-1.5">
            <li>Open the noblelink app and sign in.</li>
            <li>Tap <strong className="text-ink">Settings</strong>.</li>
            <li>Tap <strong className="text-ink">Delete account</strong> and confirm.</li>
          </ol>
          <p>Your account is deleted right away.</p>
        </section>

        <section className="space-y-2">
          <h2 className="text-[17px] leading-6 font-semibold text-ink">Without the app</h2>
          <p>Write to <a className={A} href={`mailto:${EMAIL}?subject=Delete%20my%20noblelink%20app%20account`}>{EMAIL}</a> from any address with the subject &quot;Delete my noblelink app account&quot; and the phone number you sign in with. We check that the number is yours before deleting anything, then delete the account within 7 days and reply when it is done.</p>
        </section>

        <section className="space-y-2">
          <h2 className="text-[17px] leading-6 font-semibold text-ink">What we delete</h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>Your app account: phone number, name and email.</li>
            <li>Your devices and push notification tokens.</li>
            <li>Your favorite salons and barbers, and your saved looks.</li>
          </ul>
          <p>Salons keep the records of visits you booked with them (date, service, the name and phone on the booking), as their business records, for up to 3 years as our <Link className={A} href="/legal/privacy">Privacy Policy</Link> describes. To remove those, contact the salon or write to us.</p>
        </section>

        <section id="salon-owners" className="space-y-2 scroll-mt-20 border-t border-border pt-6">
          <h2 className="text-[17px] leading-6 font-semibold text-ink">Salon owners</h2>
          <p>In the Noble Booking Business app: <strong className="text-ink">Salon → Account → Delete account</strong>, then type your salon name to confirm. Or write to <a className={A} href={`mailto:${EMAIL}?subject=Delete%20my%20Noble%20salon%20account`}>{EMAIL}</a> from the email you sign in with.</p>
          <p>What happens right away:</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>Your subscription is cancelled, so you are not charged again.</li>
            <li>Your booking page goes offline and clients can no longer book.</li>
            <li>Upcoming bookings are cancelled and those clients get the usual &quot;cancelled by the salon&quot; message.</li>
            <li>You can no longer sign in, and notifications to your devices stop.</li>
          </ul>
          <p>After 30 days we delete your salon for good: your login, the salon profile, services, barbers, hours and time off, booking records, photos and AI looks. Until then you can ask us to restore the salon by writing to {EMAIL}. Payment records are kept as required for tax purposes.</p>
        </section>
      </div>
    </main>
  )
}
