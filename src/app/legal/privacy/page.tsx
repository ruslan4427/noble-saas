import Link from 'next/link'
import type { Metadata } from 'next'
import Logo from '@/components/Logo'

export const metadata: Metadata = {
  title: 'Privacy Policy — Noble',
  description: 'Privacy Policy for Noble booking platform.',
}

const UPDATED = 'December 27, 2026'
const COMPANY = 'Noble'
const SITE = 'noblelink.app'
const EMAIL = 'support@noblelink.app'

export default function PrivacyPolicy() {
  return (
    <main className="min-h-screen bg-bg text-ink">
      <nav className="flex h-16 items-center justify-between border-b border-border bg-surface px-6">
        <Link href="/" className="inline-flex items-center" aria-label="noblelink — home"><Logo height={26} title="" tone="light" /></Link>
        <Link href="/legal" className="text-sm text-ink-secondary hover:text-ink transition">← Legal</Link>
      </nav>

      <div className="max-w-2xl mx-auto px-6 py-12 space-y-8">
        <div>
          <h1 className="text-[36px] leading-[42px] font-semibold tracking-[-0.03em] mb-2">Privacy Policy</h1>
          <p className="text-ink-muted text-sm">Last updated: {UPDATED}</p>
        </div>

        <Section title="1. Who We Are">
          <p>{COMPANY} (&quot;we&quot;, &quot;us&quot;, &quot;our&quot;) operates the booking platform at {SITE}. This Privacy Policy explains how we collect, use, and protect information about salon owners and their clients.</p>
        </Section>

        <Section title="2. Information We Collect">
          <p>We collect the following categories of information:</p>
          <ul>
            <li><strong>Account information:</strong> name, email address, and password when you create an account.</li>
            <li><strong>Business information:</strong> salon name, address, phone number, and social media links.</li>
            <li><strong>Client booking data:</strong> client name, phone number, email address, appointment date and time, and service selected — provided by clients at the time of booking.</li>
            <li><strong>Payment information:</strong> billing details processed securely by Stripe. We do not store card numbers.</li>
            <li><strong>Usage data:</strong> pages visited, features used, and device/browser information.</li>
          </ul>
        </Section>

        <Section title="3. How We Use Your Information">
          <ul>
            <li>To operate and provide the booking platform.</li>
            <li>To send appointment confirmation emails to clients.</li>
            <li>To send SMS appointment reminders — only when the client has explicitly opted in (see Section 6).</li>
            <li>To process subscription payments via Stripe.</li>
            <li>To send service announcements and account-related notifications.</li>
            <li>To improve platform performance and fix issues.</li>
          </ul>
        </Section>

        <Section title="4. SMS Communications">
          <p>We send SMS messages only to clients who have explicitly opted in by entering their mobile phone number during the booking process and agreeing to receive SMS appointment reminders via a required consent checkbox. Consent is tied to the specific phone number provided at the time of booking.</p>

          <p>Message frequency varies depending on booking activity. Typically, clients receive 1 SMS message per booking (for example, a reminder sent approximately 2 hours before the appointment). Additional messages may be sent for booking updates or changes.</p>

          <p><strong>Message and data rates may apply.</strong> Msg &amp; Data rates may apply. Carriers are not liable for delayed or undelivered messages.</p>

          <p>To opt out, reply <strong>STOP</strong> to any SMS message. After opting out, no further messages will be sent unless the user opts in again.</p>

          <p>For help, reply <strong>HELP</strong> or contact <a href={`mailto:${EMAIL}`} className="text-accent-ink underline underline-offset-2 hover:text-accent-ink-hover">{EMAIL}</a>.</p>

          <p>We do not sell, rent, or share phone numbers or SMS consent data with third parties for marketing or promotional purposes.</p>

          <p>SMS communications are strictly transactional and related to appointment scheduling. We do not send marketing or promotional messages.</p>
        </Section>

        <Section title="5. Sharing of Information">
          <p>We do not sell your personal information. We share data only with:</p>
          <ul>
            <li><strong>Stripe</strong> — payment processing.</li>
            <li><strong>Twilio</strong> — SMS delivery.</li>
            <li><strong>Resend</strong> — transactional email delivery.</li>
            <li><strong>Supabase</strong> — secure database hosting.</li>
            <li><strong>Sentry</strong> — error monitoring (no personal data logged).</li>
            <li><strong>Vercel</strong> — application hosting.</li>
          </ul>
          <p className="mt-2">All service providers are bound by data processing agreements and applicable privacy laws.</p>
        </Section>

        <Section title="6. Data Retention">
          <p>We retain booking records for up to 3 years for business reporting purposes. Account data is retained while your account is active. You may request deletion at any time by contacting {EMAIL}.</p>
          <p>If a salon owner deletes their account, the salon is switched off at once and its data (login, salon profile, staff, services, booking records, photos and AI looks) is deleted 30 days later, as described at <Link href="/account/delete#salon-owners" className="text-accent-ink underline underline-offset-2 hover:text-accent-ink-hover">noblelink.app/account/delete</Link>. Payment records are kept as required for tax purposes.</p>
        </Section>

        <Section id="ai-photos" title="7. AI Hairstyle Previews">
          <p>If a salon offers the AI hairstyle consultant, a client can choose to try a haircut on their own photo. This is optional and starts only after the client confirms they are 18 or older, that the photo is of them, and that they agree to this processing.</p>
          <ul>
            <li>We send the photo to our AI provider (Google) to check where the client&apos;s hair grows (hair, scalp and beard only), so the preview never adds hair a haircut can&apos;t, and to draw the new hairstyle. This hair check is not stored and is never used to identify anyone. Reference photos (for example, a haircut the client likes) are used only for that request and deleted right away.</li>
            <li>If the client does not share a look with the salon, we do not keep their photo: it is deleted as soon as the preview is made. Previews they do not share are deleted within 24 hours.</li>
            <li><strong>If the client chooses to share a look with the salon</strong> (a separate checkbox on the result screen), we keep, so the barber can see the work before the visit: the chosen preview, its side view if the client made one (an approximate AI drawing), and the client&apos;s current photo. The current photo is reduced in size and stored without location or other metadata.</li>
            <li>Only that salon can see these images, through links that expire after 10 minutes. We delete all of them 30 days after the appointment, or right away if the appointment is cancelled. The salon can delete them at any time with one button, and the client can ask us to delete them by writing to <a href={`mailto:${EMAIL}`} className="text-accent-ink underline underline-offset-2 hover:text-accent-ink-hover">{EMAIL}</a>.</li>
            <li>We never use these photos to identify anyone, to build face templates, or to train AI.</li>
            <li>The salon decided to offer this feature and is responsible for its use.</li>
          </ul>
        </Section>

        <Section id="noble-app" title="8. The Noble App (for clients)">
          <p>Clients can use the optional Noble app for iPhone and Android. If you use it:</p>
          <ul>
            <li><strong>Sign-in:</strong> you sign in with your US phone number and a one-time code we send by SMS (through our SMS provider, Twilio). We keep your phone number, and the name and email you choose to add.</li>
            <li><strong>Your bookings:</strong> the app shows bookings made with your verified phone number at salons that use Noble, for the last 12 months. Salons see the bookings you make, as they do on the web.</li>
            <li><strong>Notifications:</strong> if you allow them, we keep a push token for your device and send booking confirmations and reminders through Apple, Google and Expo push services. You can turn them off in the app or in your phone&apos;s settings. While push works, we send SMS only as a fallback.</li>
            <li><strong>Favorites:</strong> the salons and barbers you star.</li>
            <li>We do not use advertising trackers in the app and do not sell your data.</li>
            <li><strong>Deleting your account:</strong> in the app, Settings → Delete account, or as described at <Link href="/account/delete" className="text-accent-ink underline underline-offset-2 hover:text-accent-ink-hover">noblelink.app/account/delete</Link>. We delete your app account, devices, favorites and saved looks right away. Salons keep the records of your past visits, as business records, as described in section 6.</li>
          </ul>
        </Section>

        <Section title="9. Your Rights">
          <p>Depending on your jurisdiction, you may have the right to:</p>
          <ul>
            <li>Access the personal data we hold about you.</li>
            <li>Request correction or deletion of your data.</li>
            <li>Opt out of SMS communications at any time by replying STOP.</li>
            <li>Lodge a complaint with your local data protection authority.</li>
          </ul>
          <p className="mt-2">To exercise these rights, contact {EMAIL}.</p>
        </Section>

        <Section title="10. Security">
          <p>We use industry-standard security measures including encrypted connections (HTTPS), row-level security in our database, and restricted access to production systems. No method of transmission over the internet is 100% secure.</p>
        </Section>

        <Section title="11. Children's Privacy">
          <p>Our platform is not directed to children under 13. We do not knowingly collect personal information from children.</p>
        </Section>

        <Section title="12. Changes to This Policy">
          <p>We may update this Privacy Policy from time to time. We will notify account holders by email of material changes. Continued use of the platform after changes constitutes acceptance.</p>
        </Section>

        <Section title="13. Contact Us">
          <p>For privacy-related questions or requests:</p>
          <p className="mt-2">
            <strong>{COMPANY}</strong><br />
            Email: <a href={`mailto:${EMAIL}`} className="text-accent-ink underline underline-offset-2 hover:text-accent-ink-hover">{EMAIL}</a><br />
            Website: <a href={`https://${SITE}`} className="text-accent-ink underline underline-offset-2 hover:text-accent-ink-hover">{SITE}</a>
          </p>
        </Section>
      </div>
    </main>
  )
}

function Section({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="space-y-2 scroll-mt-20">
      <h2 className="text-[17px] leading-6 font-semibold text-ink">{title}</h2>
      <div className="text-ink-secondary text-sm leading-relaxed space-y-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5 [&_strong]:text-ink">
        {children}
      </div>
    </section>
  )
}
