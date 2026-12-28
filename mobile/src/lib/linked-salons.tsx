// Spec 006 stage B · the client's linked salons, kept on this device (SecureStore). A salon is linked by QR, a
// pasted link, the salon code, a universal link / App Link, or (Android, first launch) the Play install referrer.
import * as Application from 'expo-application'
import * as SecureStore from 'expo-secure-store'
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { Platform } from 'react-native'
import { currentSalon, EMPTY, linkSalon, mergeBookedSalons, parseLinked, salonFromReferrer, selectSalon, unlinkSalon, type LinkedSalon, type LinkedState } from '@shared/linked-salons'
import type { ResolvedSalon } from '@shared/salon-code'
import { api } from '@/lib/api'

const KEY = 'noble.linkedSalons.v1'
const REFERRER_KEY = 'noble.installReferrerChecked'

interface Ctx {
  ready: boolean
  salons: LinkedSalon[]
  current: LinkedSalon | null
  link: (s: ResolvedSalon) => void
  select: (slug: string) => void
  unlink: (slug: string) => void
  /** Salons from the client's bookings (verified phone) join the list; the current salon stays. */
  mergeBooked: (booked: { slug: string; name: string; address: string | null }[]) => void
}
const LinkedCtx = createContext<Ctx>({ ready: false, salons: [], current: null, link: () => {}, select: () => {}, unlink: () => {}, mergeBooked: () => {} })

async function save(s: LinkedState) {
  try { await SecureStore.setItemAsync(KEY, JSON.stringify(s)) } catch { /* the list still works for this session */ }
}

/** Android, first launch only: the salon the client came from (salon=<slug> in the Play referrer). */
async function fromInstallReferrer(): Promise<ResolvedSalon | null> {
  if (Platform.OS !== 'android') return null
  try {
    if (await SecureStore.getItemAsync(REFERRER_KEY)) return null
    await SecureStore.setItemAsync(REFERRER_KEY, '1')
    const slug = salonFromReferrer(await Application.getInstallReferrerAsync())
    return slug ? await api.resolve(slug) : null
  } catch { return null }
}

export function LinkedSalonsProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<LinkedState>(EMPTY)
  const [ready, setReady] = useState(false)

  const update = useCallback((f: (s: LinkedState) => LinkedState) => {
    setState((s) => { const n = f(s); if (n !== s) void save(n); return n })
  }, [])

  useEffect(() => {
    let live = true
    void (async () => {
      let s = parseLinked(await SecureStore.getItemAsync(KEY).catch(() => null))
      if (!s.salons.length) {
        const r = await fromInstallReferrer()
        if (r) { s = linkSalon(s, r); void save(s) }
      }
      if (live) { setState(s); setReady(true) }
    })()
    return () => { live = false }
  }, [])

  const value = useMemo<Ctx>(() => ({
    ready,
    salons: state.salons,
    current: currentSalon(state),
    link: (s) => update((x) => linkSalon(x, s)),
    select: (slug) => update((x) => selectSalon(x, slug)),
    unlink: (slug) => update((x) => unlinkSalon(x, slug)),
    mergeBooked: (b) => update((x) => mergeBookedSalons(x, b)),
  }), [ready, state, update])

  return <LinkedCtx.Provider value={value}>{children}</LinkedCtx.Provider>
}

export const useLinkedSalons = () => useContext(LinkedCtx)
