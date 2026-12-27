import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import { FlatList, Pressable, RefreshControl, Text, TextInput, View } from 'react-native'
import type { OwnerClient } from '@shared/owner-api'
import { api } from '@/lib/api'
import { displayPhone, shortDate } from '@/lib/format'
import { color, font, radius, space, layout } from '@/lib/theme'
import { Notice } from '@/lib/ui'

// Everyone who booked: name, phone, visits, last visit. Search by name, phone or email.
export default function Clients() {
  const router = useRouter()
  const [list, setList] = useState<OwnerClient[] | null>(null)
  const [q, setQ] = useState('')
  const [err, setErr] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const load = useCallback(async () => {
    try { setList((await api.clients()).clients); setErr('') } catch (e) { setErr((e as Error).message) }
  }, [])
  useFocusEffect(useCallback(() => { void load() }, [load]))

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase(), digits = t.replace(/\D/g, '')
    if (!t) return list ?? []
    return (list ?? []).filter((c) => c.name.toLowerCase().includes(t) || (c.email ?? '').toLowerCase().includes(t) || (digits.length >= 3 && (c.phone ?? '').includes(digits)))
  }, [list, q])

  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: space(4), paddingBottom: space(2) }}>
        <TextInput value={q} onChangeText={setQ} placeholder="Search name, phone or email" placeholderTextColor={color.inkMuted} clearButtonMode="while-editing"
          autoCorrect={false} accessibilityLabel="Search clients"
          style={[font.body, { minHeight: 44, borderWidth: 1, borderColor: color.borderControl, borderRadius: radius.control, paddingHorizontal: space(3), backgroundColor: color.surface, color: color.ink }]} />
      </View>
      {!!err && <View style={{ paddingHorizontal: space(4) }}><Notice tone="danger" text={err} /></View>}
      <FlatList data={shown} keyExtractor={(c) => c.key} contentContainerStyle={{ padding: space(4), paddingTop: space(2), gap: space(2) }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false) }} />}
        ListEmptyComponent={list === null ? <Text style={[font.small, { color: color.inkMuted }]}>Loading…</Text> : <Notice text={q ? 'No one matches.' : 'No clients yet. They appear here after their first booking.'} />}
        renderItem={({ item: c }) => (
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/clients/[key]', params: { key: c.key, name: c.name } })}
            style={({ pressed }) => [{ backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.card, paddingHorizontal: layout.card, paddingVertical: space(4), gap: 2 }, pressed && { backgroundColor: color.surfaceMuted }]}>
            <Text style={[font.body, { fontWeight: '600', color: color.ink }]}>{c.name}</Text>
            <Text style={[font.small, { color: color.inkSecondary }]}>
              {[c.phone ? displayPhone(c.phone) : c.email, `${c.visits} visit${c.visits === 1 ? '' : 's'}`, c.last_visit ? `last ${shortDate(c.last_visit)}` : null, c.next_visit ? `next ${shortDate(c.next_visit)}` : null, c.no_shows ? `${c.no_shows} no-show${c.no_shows === 1 ? '' : 's'}` : null].filter(Boolean).join(' · ')}
            </Text>
          </Pressable>
        )} />
    </View>
  )
}
