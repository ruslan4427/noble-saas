// The owner's salon, its barbers and services, loaded once after sign-in and shared by every screen.
import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { useSession } from '@/lib/session'
import { loadOwnSalon, loadServices, loadStaff, type OwnSalon, type Service, type Staff } from './data'

interface Ctx { salon: OwnSalon | null | undefined; staff: Staff[]; services: Service[]; tz: string; error: string; reload: () => Promise<void> }
const SalonCtx = createContext<Ctx>({ salon: undefined, staff: [], services: [], tz: 'America/New_York', error: '', reload: async () => {} })

export function SalonProvider({ children }: { children: React.ReactNode }) {
  const { session } = useSession()
  const [salon, setSalon] = useState<OwnSalon | null | undefined>(undefined)
  const [staff, setStaff] = useState<Staff[]>([])
  const [services, setServices] = useState<Service[]>([])
  const [error, setError] = useState('')
  const userId = session?.user.id
  const reload = useCallback(async () => {
    if (!userId) { setSalon(undefined); return }
    try {
      const s = await loadOwnSalon(userId)
      setSalon(s)
      if (s) { const [st, sv] = await Promise.all([loadStaff(s.id), loadServices(s.id)]); setStaff(st); setServices(sv) }
      setError('')
    } catch (e) { setError((e as Error).message) }
  }, [userId])
  useEffect(() => { void reload() }, [reload])
  return <SalonCtx.Provider value={{ salon, staff, services, tz: salon?.timezone || 'America/New_York', error, reload }}>{children}</SalonCtx.Provider>
}

export const useSalon = () => useContext(SalonCtx)
