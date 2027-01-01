import { Link, Stack, useFocusEffect, useRouter } from 'expo-router'
import Svg, { Circle, Path } from 'react-native-svg'
import { BackButton, PrimaryButton } from '@core/booking-flow'
import { useCallback, useEffect, useState } from 'react'
import { Platform, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import type { ClientBooking, ClientBookingsResponse, ClientSalon } from '@shared/client-api'
import { BookingCard } from '@/components/BookingCard'
import { AiLookEntry } from '@/components/ai-look-entry'
import { ListCard, MoreRow, OVERLINE, SalonHero, ServiceRow, TeamCard, salonAccent } from '@/components/salon-home'
import { Button, Notice } from '@/components/ui'
import { api, ApiError } from '@/lib/api'
import { price } from '@/lib/format'
import { useLinkedSalons } from '@/lib/linked-salons'
import { color, font, space, TOUCH } from '@/lib/theme'

const errText = (e: unknown) =>
  e instanceof ApiError && e.code === 'UNAVAILABLE' ? 'The noblelink app is not available yet. You can still book on the salon’s page.' : (e as Error).message

/** Salon name + chevron in the header: opens the switcher. Only with two or more salons. */
function SwitcherTitle({ name }: { name: string }) {
  return (
    <Link href="/salons" asChild>
      <Pressable accessibilityRole="button" accessibilityLabel={`${name}. Switch barbershop`} hitSlop={8}
        style={{ minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: space(1), maxWidth: 240 }}>
        <Text style={[font.body, { color: color.ink, fontWeight: '600' }]} numberOfLines={1}>{name}</Text>
        <Text style={{ color: color.inkSecondary, fontSize: 14 }} accessibilityElementsHidden>▾</Text>
      </Pressable>
    </Link>
  )
}

// Spec 006 stage B · "My barbershop": the app opens straight into the current salon, built like the web salon page
// (hero with Book online, Services card), with this client's visits there. Two or more salons: a switcher on top.
export default function Home() {
  const router = useRouter()
  const linked = useLinkedSalons()
  const current = linked.current
  const [data, setData] = useState<ClientBookingsResponse | null>(null)
  const [salon, setSalon] = useState<ClientSalon | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const b = await api.bookings()
      setData(b); setErr(null)
      // Salons booked under this verified number (web or app) are linked too.
      linked.mergeBooked([...b.upcoming, ...b.past].map((x) => x.salon))
    } catch (e) { setErr(errText(e)) } finally { setLoading(false) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useFocusEffect(useCallback(() => { void load() }, [load]))

  const slug = current?.slug
  useEffect(() => {
    if (!slug) { setSalon(null); return }
    let live = true
    setSalon(null)
    api.salon(slug).then((s) => { if (live) setSalon(s) }).catch((e) => { if (live) setErr(errText(e)) })
    return () => { live = false }
  }, [slug])

  // Nothing linked and nothing booked: find the barbershop first.
  useEffect(() => {
    if (linked.ready && data && !linked.salons.length) router.replace('/link')
  }, [linked.ready, linked.salons.length, data, router])

  const here = (b: ClientBooking) => b.salon.slug === slug
  const upcomingHere = data?.upcoming.filter(here) ?? []
  const pastHere = data?.past.filter((b) => here(b) && b.status !== 'cancelled') ?? []
  const elsewhere = data?.upcoming.filter((b) => !here(b)) ?? []
  const last = pastHere[0]
  const accent = salonAccent(salon?.brand_color)
  const book = (params: Record<string, string> = {}) => slug && router.push({ pathname: '/salon/[slug]', params: { slug, ...params } })

  return (
    <>
      <Stack.Screen options={{
        // One salon: no title (the hero shows the name). Two or more: the name is the switcher.
        title: '',
        headerTitle: linked.salons.length >= 2 && current ? () => <SwitcherTitle name={current.name} /> : undefined,
        // Settings as a gear: a native bar button on iOS (as the business app's ✕), an icon button on Android.
        ...(Platform.OS === 'ios'
          ? { unstable_headerRightItems: () => [{ type: 'button' as const, label: 'Settings', accessibilityLabel: 'Settings', icon: { type: 'sfSymbol' as const, name: 'gearshape' as never }, tintColor: color.ink, onPress: () => router.push('/settings') }] }
          : { headerRight: () => (
            <Link href="/settings" asChild>
              <Pressable accessibilityRole="button" accessibilityLabel="Settings" hitSlop={8} style={{ minHeight: TOUCH, minWidth: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
                <Gear />
              </Pressable>
            </Link>
          ) }),
      }} />
      <ScrollView contentContainerStyle={{ paddingBottom: space(10) }} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
        {current && (
          <SalonHero name={salon?.name ?? current.name} address={salon?.address ?? current.address} accent={accent}>
            <PrimaryButton title="Book online →" accent={{ bg: accent.accent, fg: accent.onAccent }} onPress={() => book()} />
            {last && <BackButton title={`Book again: ${last.service}${last.barber ? ` with ${last.barber.split(' ')[0]}` : ''}`}
              onPress={() => book({ service: last.service, staff: last.master_id })} />}
          </SalonHero>
        )}
        <View style={{ padding: space(4), gap: space(3) }}>
          {err && <Notice tone="danger" text={err} />}
          {!!upcomingHere.length && (
            <View style={{ gap: space(2) }}>
              <Text accessibilityRole="header" style={OVERLINE}>Your next visit</Text>
              {upcomingHere.map((b) => <BookingCard key={b.id} b={b} />)}
            </View>
          )}
          {!!slug && !!salon && <AiLookEntry slug={slug} name={salon.name} brand={salon.brand_color} accent={accent} />}
          {!!salon?.services.length && (
            <ListCard title="Services">
              {salon.services.slice(0, 5).map((s, i) => (
                <ServiceRow key={s.id} name={s.name} minutes={s.duration_min} price={price(s.price_cents)} last={i === Math.min(salon.services.length, 5) - 1}
                  onPress={() => book({ service: s.name })} />
              ))}
              {salon.services.length > 5 && <MoreRow text={`+${salon.services.length - 5} more services →`} accent={accent} onPress={() => book()} />}
            </ListCard>
          )}
          {!!salon?.staff.length && <TeamCard staff={salon.staff} onPick={(id) => book({ staff: id })} />}
          {!!pastHere.length && (
            <View style={{ gap: space(2), marginTop: space(2) }}>
              <Text accessibilityRole="header" style={OVERLINE}>Past visits</Text>
              {pastHere.slice(0, 3).map((b) => <BookingCard key={b.id} b={b} />)}
            </View>
          )}
          {!!elsewhere.length && (
            <View style={{ gap: space(2), marginTop: space(2) }}>
              <Text accessibilityRole="header" style={OVERLINE}>At your other barbershops</Text>
              {elsewhere.map((b) => <BookingCard key={b.id} b={b} />)}
            </View>
          )}
          {linked.salons.length < 2 && <Button title="Add another barbershop" tone="quiet" onPress={() => router.push('/link')} />}
        </View>
      </ScrollView>
    </>
  )
}

function Gear() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={color.ink} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <Circle cx={12} cy={12} r={3} />
    </Svg>
  )
}
