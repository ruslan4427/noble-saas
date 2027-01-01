import { useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { ActionSheetIOS, Alert, Image, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native'
import { AI_OWNER_TERMS_EN, WORKS_RIGHTS_TEXT_EN } from '@shared/ai-terms'
import { ApiError } from '@core/http'
import { api, type AiState, type CatalogDefault, type Work } from '@/lib/api'
import { API_BASE } from '@/lib/config'
import { same } from '@shared/draft'
import { useSalon } from '@/lib/salon-context'
import { useUnsavedGuard } from '@/lib/unsaved'
import { color, font, radius, space, layout } from '@/lib/theme'
import { Button, Card, Field, Label, Notice } from '@/lib/ui'
import { pickWorkPhoto } from '@/lib/work-photo'
import { SwitchRow } from '@/components/switch-row'

// AI hairstyle consultant (spec 003): on/off with the owner terms, tries per client, styles, and "Our work".
// The same server routes and texts as the web Settings card.
export default function AiSettings() {
  const { salon } = useSalon()
  const [st, setSt] = useState<AiState | null | 'off'>(null)
  const [agree, setAgree] = useState(false)
  const [showTerms, setShowTerms] = useState(false)
  const [picked, setPicked] = useState<string[] | null>(null)
  const [tries, setTries] = useState<number | null>(null) // draft, like the styles: written by Save options
  const [catalog, setCatalog] = useState<CatalogDefault | null>(null) // draft too
  const [works, setWorks] = useState<{ ready: boolean; works: Work[]; rights_version: string } | null>(null)
  const [caption, setCaption] = useState('')
  const [rights, setRights] = useState(false)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const orgId = salon?.id

  const load = useCallback(async () => {
    if (!orgId) return
    try {
      const s = await api.aiState(orgId); setSt(s); setPicked(s.card_ids ?? null); setTries(null); setCatalog(null)
      setWorks(await api.works(orgId).catch(() => null))
    } catch (e) { setSt(e instanceof ApiError && e.status === 404 ? 'off' : null); if (!(e instanceof ApiError && e.status === 404)) setErr((e as Error).message) }
  }, [orgId])
  useFocusEffect(useCallback(() => { void load() }, [load]))
  const optsDirty = !!st && st !== 'off' && ((tries !== null && tries !== (st.tries_per_client ?? 3)) || !same(picked ?? null, st.card_ids ?? null)
    || (catalog !== null && catalog !== (st.catalog_default ?? 'men')))
  useUnsavedGuard(optsDirty, () => { if (st && st !== 'off') { setPicked(st.card_ids ?? null); setTries(null); setCatalog(null) } })

  if (!salon) return null
  if (st === 'off') return <View style={{ padding: space(4) }}><Notice text="The AI consultant is not available right now." /></View>
  if (!st) return <Text style={[font.small, { color: color.inkMuted, padding: space(4) }]}>{err || 'Loading…'}</Text>
  const needsTerms = st.terms_version !== st.current_terms_version || !st.terms_accepted_at

  async function save(b: Parameters<typeof api.aiSave>[0], tag: string) {
    setBusy(tag); setErr('')
    try { const s = await api.aiSave(b); setSt(s); setPicked(s.card_ids ?? null); setTries(null); setCatalog(null); setShowTerms(false); setAgree(false) }
    catch (e) { setErr(e instanceof ApiError && e.code === 'SETTINGS_NEED_SQL' ? 'These options need a database update first. Until then clients get 3 tries and all styles.' : (e as Error).message) }
    finally { setBusy('') }
  }
  function toggle(on: boolean) {
    if (on && needsTerms) { setShowTerms(true); return }
    void save({ org_id: salon!.id, enabled: on }, 'toggle')
  }
  async function addWork(source: 'camera' | 'library') {
    if (!works) return
    setBusy('work'); setErr('')
    try {
      const p = await pickWorkPhoto(source)
      if (p === 'denied') { setErr('Camera or photo access is off for noblelink. Turn it on in your phone’s Settings.'); return }
      if (!p) return
      const fd = new FormData()
      fd.append('fields', JSON.stringify({ org_id: salon!.id, caption: caption.trim() || undefined, rights_confirmed: true, rights_version: works.rights_version }))
      fd.append('photo', { uri: p.uri, name: 'work.jpg', type: 'image/jpeg' } as unknown as Blob)
      const r = await api.addWork(fd)
      setWorks({ ...works, ...r }); setCaption(''); setRights(false)
    } catch (e) {
      const code = e instanceof ApiError ? e.code : ''
      setErr(code === 'WORKS_FULL' ? 'You have the maximum number of photos. Delete one to add another.' : code === 'WORKS_NEED_SQL' ? 'This section needs a database update first.' : 'Could not upload. Try again.')
    } finally { setBusy('') }
  }
  function chooseSource() {
    const options = ['Take photo', 'Choose from library', 'Cancel']
    const act = (i: number) => { if (i === 0) void addWork('camera'); else if (i === 1) void addWork('library') }
    if (Platform.OS === 'ios') ActionSheetIOS.showActionSheetWithOptions({ options, cancelButtonIndex: 2 }, act)
    else Alert.alert('Add a photo', undefined, [{ text: options[0], onPress: () => act(0) }, { text: options[1], onPress: () => act(1) }, { text: 'Cancel' }])
  }

  const cards = st.cards ?? []
  const chosen = picked ?? cards.map((c) => c.id)
  return (
    <ScrollView contentContainerStyle={{ padding: layout.screen, gap: layout.section, paddingBottom: space(12) }} keyboardShouldPersistTaps="handled">
      {!!err && <Notice tone="danger" text={err} />}
      <Card style={{ gap: space(2) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
          <Text style={[font.h2, { color: color.ink, flex: 1 }]}>AI hairstyle consultant</Text>
          <Text style={[font.small, { fontWeight: '600', color: st.enabled ? color.success : color.inkMuted }]}>{st.enabled ? 'On' : 'Off'}</Text>
        </View>
        <Text style={[font.body, { color: color.inkSecondary }]}>Clients can try a haircut on their own photo before booking and attach the result to the appointment.</Text>
        {st.enabled && <Text style={[font.small, font.num, { color: color.inkMuted }]}>This month: {st.usage.generations} / {st.usage.cap} previews</Text>}
        {st.terms_accepted_at && st.terms_version && <Text style={[font.small, { color: color.inkMuted }]}>Terms {st.terms_version} accepted {new Date(st.terms_accepted_at).toLocaleDateString('en-US')}</Text>}
        {!showTerms && <Button title={st.enabled ? 'Turn off' : 'Turn on'} tone={st.enabled ? 'secondary' : 'primary'} busy={busy === 'toggle'} disabled={!!busy} onPress={() => toggle(!st.enabled)} />}
      </Card>

      {showTerms && (
        <Card style={{ gap: space(3) }}>
          <Text style={[font.body, { fontWeight: '600', color: color.ink }]}>Before you turn it on</Text>
          {AI_OWNER_TERMS_EN.map((t) => <Text key={t} style={[font.small, { color: color.inkSecondary }]}>•  {t}</Text>)}
          <Text style={[font.small, { color: color.ink, textDecorationLine: 'underline' }]} onPress={() => Linking.openURL(`${API_BASE}/legal/terms`)}>Full Terms</Text>
          <SwitchRow label={`I agree to the AI consultant terms (version ${st.current_terms_version}).`} value={agree} onChange={setAgree} a11y="I agree to the AI consultant terms" />
          <Button title="Turn on" busy={busy === 'toggle'} disabled={!agree || !!busy} onPress={() => save({ org_id: salon.id, enabled: true, accept_terms_version: st.current_terms_version }, 'toggle')} />
          <Button title="Cancel" tone="quiet" onPress={() => setShowTerms(false)} />
        </Card>
      )}

      {st.enabled && <>
        <Label>Tries per client</Label>
        <View style={{ flexDirection: 'row', gap: space(2) }}>
          {[1, 2, 3].map((n) => {
            const on = (tries ?? st.tries_per_client ?? 3) === n
            return (
              <Pressable key={n} accessibilityRole="radio" accessibilityState={{ selected: on }} disabled={!!busy} onPress={() => setTries(n)}
                style={{ minWidth: 56, minHeight: 44, borderRadius: radius.pill, borderWidth: 1, borderColor: on ? color.ink : color.borderControl, backgroundColor: on ? color.ink : color.surface, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={[font.body, font.num, { fontWeight: '600', color: on ? color.onInk : color.ink }]}>{n}</Text>
              </Pressable>
            )
          })}
        </View>
        <Text style={[font.small, { color: color.inkMuted }]}>Each try makes one front preview. Up to 3.</Text>

        {st.catalog_default !== undefined && <>
          <Label>Salon type</Label>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
            {([['men', 'Barbershop'], ['women', "Women's salon"], ['ask', 'Unisex']] as const).map(([v, label]) => {
              const on = (catalog ?? st.catalog_default ?? 'men') === v
              return (
                <Pressable key={v} accessibilityRole="radio" accessibilityState={{ selected: on }} disabled={!!busy} onPress={() => setCatalog(v)}
                  style={{ minHeight: 44, paddingHorizontal: space(4), borderRadius: radius.pill, borderWidth: 1, borderColor: on ? color.ink : color.borderControl, backgroundColor: on ? color.ink : color.surface, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={[font.body, { fontWeight: '600', color: on ? color.onInk : color.ink }]}>{label}</Text>
                </Pressable>
              )
            })}
          </View>
          <Text style={[font.small, { color: color.inkMuted }]}>Which styles clients see first: men’s, women’s, or they choose. They can always switch.</Text>
        </>}

        {cards.length > 0 && <>
          <Label>Styles in “I don’t know what I want”</Label>
          <Text style={[font.small, font.num, { color: color.inkMuted }]}>{chosen.length} selected · at least 4</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
            {cards.map((c) => {
              const on = chosen.includes(c.id)
              return (
                <Pressable key={c.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={c.name}
                  onPress={() => setPicked(on ? chosen.filter((x) => x !== c.id) : [...chosen, c.id])}
                  style={{ width: '31%', borderRadius: radius.control, borderWidth: 2, borderColor: on ? color.ink : 'transparent', padding: 2, opacity: on ? 1 : 0.5 }}>
                  <Image source={{ uri: `${API_BASE}/ai-looks/cards/${c.image}.webp` }} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: 6 }} accessibilityIgnoresInvertColors />
                  <Text style={[font.small, { color: color.ink, fontSize: 11 }]} numberOfLines={2}>{c.name}</Text>
                </Pressable>
              )
            })}
          </View>
          <Button title="Show all styles" tone="quiet" onPress={() => setPicked(null)} />
        </>}
        {optsDirty && <Text style={[font.small, { color: color.inkMuted, textAlign: 'center' }]}>You have unsaved changes.</Text>}
        <Button title="Save options" busy={busy === 'opts'} disabled={!optsDirty || chosen.length < 4 || !!busy}
          onPress={() => save({ org_id: salon.id, ...(tries !== null ? { tries_per_client: tries } : {}), ...(catalog !== null ? { catalog_default: catalog } : {}), card_ids: picked === null || chosen.length === cards.length ? null : chosen }, 'opts')} />

        {works && (
          <Card style={{ gap: space(3) }}>
            <Text style={[font.h2, { color: color.ink }]}>Our work</Text>
            <Text style={[font.small, { color: color.inkSecondary }]}>Photos of haircuts done in your salon. Clients see them in “I don’t know what I want” and can try one on their own photo.</Text>
            {!works.ready ? <Notice text="This section needs a database update first." /> : <>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
                {works.works.map((w) => (
                  <Pressable key={w.id} style={{ width: '31%' }} accessibilityRole="button" accessibilityLabel={`Delete photo ${w.caption ?? ''}`}
                    onPress={() => Alert.alert('Delete this photo?', undefined, [{ text: 'Keep', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => {
                      try { const r = await api.deleteWork(salon.id, w.id); setWorks({ ...works, ...r }) } catch { setErr('Could not delete. Try again.') }
                    } }])}>
                    <Image source={{ uri: w.url }} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: 6 }} accessibilityIgnoresInvertColors />
                    <Text style={[font.small, { color: color.ink, fontSize: 11 }]} numberOfLines={1}>{w.caption ?? ' '}</Text>
                  </Pressable>
                ))}
              </View>
              <Field id="caption" label="Style name (optional)" value={caption} onChangeText={setCaption} maxLength={60} />
              <SwitchRow label={WORKS_RIGHTS_TEXT_EN} value={rights} onChange={setRights} a11y="Photo rights confirmation" />
              <Text style={[font.small, { color: color.inkMuted }]}>Use photos where the haircut is clearly visible. No client photos from AI previews.</Text>
              <Button title="Add a photo" busy={busy === 'work'} disabled={!rights || !!busy} onPress={chooseSource} />
            </>}
          </Card>
        )}
      </>}
    </ScrollView>
  )
}
