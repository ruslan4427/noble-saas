import { Link, Stack, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import type { ClientBookingsResponse } from '@shared/client-api'
import { BookingCard } from '@/components/BookingCard'
import { Label, Notice } from '@/components/ui'
import { api, ApiError } from '@/lib/api'
import { color, font, space, TOUCH } from '@/lib/theme'

// My bookings: upcoming first, then the last 12 months, across every Noble salon where this number booked.
export default function MyBookings() {
  const [data, setData] = useState<ClientBookingsResponse | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try { setData(await api.bookings()); setErr(null) } catch (e) {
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
