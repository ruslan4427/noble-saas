import { Link, Stack, useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import type { ClientBooking, ClientBookingsResponse, ClientSalon } from '@shared/client-api'
import { BookingCard } from '@/components/BookingCard'
import { ListCard, OVERLINE, SalonHero, ServiceRow } from '@/components/salon-home'
import { Button, Notice } from '@/components/ui'
import { api, ApiError } from '@/lib/api'
import { price } from '@/lib/format'
import { useLinkedSalons } from '@/lib/linked-salons'
import { color, font, space, TOUCH } from '@/lib/theme'

const errText = (e: unknown) =>
  e instanceof ApiError && e.code === 'UNAVAILABLE' ? 'The Noble app is not available yet. You can still book on the salon’s page.' : (e as Error).message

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
  const book = (params: Record<string, string> = {}) => slug && router.push({ pathname: '/salon/[slug]', params: { slug, ...params } })

  return (
    <>
      <Stack.Screen options={{
        // One salon: no title (the hero shows the name). Two or more: the name is the switcher.
        title: '',
        headerTitle: linked.salons.length >= 2 && current ? () => <SwitcherTitle name={current.name} /> : undefined,
        headerRight: () => (
          <Link href="/settings" asChild>
            <Pressable accessibilityRole="button" accessibilityLabel="Settings" hitSlop={8} style={{ minHeight: TOUCH, minWidth: TOUCH, alignItems: 'flex-end', justifyContent: 'center' }}>
              <Text style={[font.body, { color: color.ink, fontWeight: '600' }]}>Settings</Text>
            </Pressable>
          </Link>
        ),
      }} />
      <ScrollView contentContainerStyle={{ paddingBottom: space(10) }} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
        {current && (
          <SalonHero name={current.name} address={salon?.address ?? current.address}>
            <Button title="Book online" onPress={() => book()} />
            {last && <Button title={`Book again: ${last.service}${last.barber ? ` with ${last.barber.split(' ')[0]}` : ''}`} tone="secondary"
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
          {!!salon?.services.length && (
            <ListCard title="Services">
              {salon.services.map((s, i) => (
                <ServiceRow key={s.id} name={s.name} minutes={s.duration_min} price={price(s.price_cents)} last={i === salon.services.length - 1}
                  onPress={() => book({ service: s.name })} />
              ))}
            </ListCard>
          )}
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
