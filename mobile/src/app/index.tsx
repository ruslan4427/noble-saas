import { Link, Stack, useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import type { ClientBookingsResponse, ClientFavorite } from '@shared/client-api'
import { BookingCard } from '@/components/BookingCard'
import { Label, Notice } from '@/components/ui'
import { api, ApiError } from '@/lib/api'
import { useLinkedSalons } from '@/lib/linked-salons'
import { color, font, space, TOUCH } from '@/lib/theme'

// My bookings: upcoming first, then the last 12 months, across every Noble salon where this number booked.
export default function MyBookings() {
  const router = useRouter()
  const linked = useLinkedSalons()
  const [data, setData] = useState<ClientBookingsResponse | null>(null)
  const [favs, setFavs] = useState<ClientFavorite[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try { const [b, f] = await Promise.all([api.bookings(), api.favorites().catch(() => ({ favorites: [] }))]); setData(b); setFavs(f.favorites); setErr(null) } catch (e) {
      setErr(e instanceof ApiError && e.code === 'UNAVAILABLE' ? 'The Noble app is not available yet. You can still book on the salon’s page.' : (e as Error).message)
    } finally { setLoading(false) }
  }, [])
  useFocusEffect(useCallback(() => { void load() }, [load]))

  return (
    <>
      <Stack.Screen options={{ headerRight: () => (
        <Link href="/settings" asChild>
          <Pressable accessibilityRole="button" accessibilityLabel="Settings" hitSlop={8} style={{ minHeight: TOUCH, minWidth: TOUCH, alignItems: 'flex-end', justifyContent: 'center' }}>
            <Text style={[font.body, { color: color.ink, fontWeight: '600' }]}>Settings</Text>
          </Pressable>
        </Link>
      ) }} />
      <ScrollView contentContainerStyle={{ padding: space(4), gap: space(3) }} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
        {err && <Notice tone="danger" text={err} />}
        {data && (
          <>
            {(() => {
              // Your salons: starred first, then every salon you booked in (newest first), each once.
              const seen = new Set<string>()
              const list = [...favs.filter((f) => !f.staff_id).map((f) => ({ ...f.salon, star: true })), ...linked.salons.map((x) => ({ slug: x.slug, name: x.name, star: false })), ...[...data.upcoming, ...data.past].map((b) => ({ ...b.salon, star: false }))]
                .filter((x) => (seen.has(x.slug) ? false : (seen.add(x.slug), true)))
              return (
                <View style={{ gap: space(2), marginBottom: space(4) }}>
                  <Label>Your salons</Label>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(2) }}>
                    {list.map((x) => (
                      <Pressable key={x.slug} accessibilityRole="button" accessibilityLabel={`Book at ${x.name}`} onPress={() => router.push({ pathname: '/salon/[slug]', params: { slug: x.slug } })}
                        style={{ minHeight: TOUCH, paddingHorizontal: space(4), borderRadius: 999, borderWidth: 1, borderColor: color.border, backgroundColor: color.surface, justifyContent: 'center' }}>
                        <Text style={[font.body, { color: color.ink, fontWeight: '600' }]}>{x.star ? '★ ' : ''}{x.name}</Text>
                      </Pressable>
                    ))}
                    <Pressable accessibilityRole="button" accessibilityLabel="Add a barbershop" onPress={() => router.push('/link')}
                      style={{ minHeight: TOUCH, paddingHorizontal: space(4), borderRadius: 999, borderWidth: 1, borderStyle: 'dashed', borderColor: color.borderControl, justifyContent: 'center' }}>
                      <Text style={[font.body, { color: color.inkSecondary, fontWeight: '600' }]}>+ Add barbershop</Text>
                    </Pressable>
                  </ScrollView>
                </View>
              )
            })()}
            <Label>Upcoming</Label>
            {data.upcoming.length ? data.upcoming.map((b) => <BookingCard key={b.id} b={b} />)
              : <Notice text="No upcoming visits. Book on your salon’s page and it will show up here." />}
            {!!data.past.length && (
              <View style={{ marginTop: space(4), gap: space(3) }}>
                <Label>Past</Label>
                {data.past.map((b) => <BookingCard key={b.id} b={b} />)}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </>
  )
}
