import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { Linking, ScrollView, Share, Text } from 'react-native'
import { billingLine } from '@shared/billing-status'
import { color, font, space, layout } from '@/lib/theme'
import { Button, Card, Label, Notice } from '@/lib/ui'
import { api } from '@/lib/api'
import { API_BASE } from '@/lib/config'
import { bookingLink, bookingLinkText } from '@/lib/salon'
import { enablePush, forgetPush, pushIsOn } from '@/lib/push'
import { useSalon } from '@/lib/salon-context'
import { useSession } from '@/lib/session'
import { supabase } from '@/lib/supabase'

// Account: the booking link, notifications, sign out. (Salon setup, billing and account deletion come in 2c–2d.)
export default function Account() {
  const router = useRouter()
  const { session } = useSession()
  const { salon } = useSalon()
  const [push, setPush] = useState<'unknown' | 'available' | 'on' | 'off'>('unknown')
  const [msg, setMsg] = useState('')
  const [billingLink, setBillingLink] = useState(false)

  useFocusEffect(useCallback(() => {
    void (async () => {
      const me = await api.me().catch(() => null)
      setBillingLink(!!me?.billing_link)
      const available = !!me?.push_available
      setPush(!available ? 'off' : (await pushIsOn()) ? 'on' : 'available')
    })()
  }, []))

  const link = salon ? bookingLink(salon.slug) : ''
  return (
    <ScrollView contentContainerStyle={{ padding: layout.screen, gap: layout.section }}>
      {salon && (
        <Card style={{ gap: space(2) }}>
          <Label>Booking link</Label>
          <Text style={[font.body, { color: color.ink }]} selectable>{salon ? bookingLinkText(salon.slug) : ''}</Text>
          <Button title="Share link" tone="secondary" onPress={() => Share.share({ message: link, url: link })} />
        </Card>
      )}
      {salon && (() => {
        const b = billingLine(salon.sub_status, salon.trial_ends_at)
        return (
          <Card style={{ gap: space(2) }}>
            <Label>Subscription</Label>
            <Text style={[font.body, { fontWeight: '600', color: b.tone === 'danger' ? color.danger : color.ink }]}>{b.text}</Text>
            {billingLink
              ? <Button title="Manage subscription" tone="secondary" onPress={() => Linking.openURL(`${API_BASE}/billing`)} />
              : <Text style={[font.small, { color: color.inkMuted }]}>Your subscription is managed on the noblelink website.</Text>}
          </Card>
        )
      })()}
      {salon && push === 'available' && (
        <Card style={{ gap: space(3) }}>
          <Text style={[font.h2, { color: color.ink }]}>Know the moment someone books</Text>
          <Text style={[font.body, { color: color.inkSecondary }]}>Get a notification for every new booking, cancellation and time change. You can turn it off any time.</Text>
          {!!msg && <Notice text={msg} />}
          <Button title="Turn on notifications" onPress={async () => {
            try {
              const r = await enablePush()
              if (r === 'on') setPush('on')
              else setMsg(r === 'denied' ? 'Notifications are off for noblelink. Turn them on in your phone’s Settings.' : 'Notifications are not available on this device.')
            } catch (e) { setMsg((e as Error).message) }
          }} />
        </Card>
      )}
      {push === 'on' && <Notice tone="ok" text="Notifications are on for new bookings and changes." />}
      <Text style={[font.small, { color: color.inkMuted }]}>Signed in as {session?.user.email}</Text>
      <Button title="Sign out" tone="quiet" onPress={async () => { await forgetPush(); await supabase.auth.signOut() }} />
      <Button title="Delete account" tone="quiet" onPress={() => router.push('/delete-account')} />
    </ScrollView>
  )
}
