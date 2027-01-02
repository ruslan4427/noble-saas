'use client'
export const dynamic = 'force-dynamic'
import { useEffect, useState, useCallback, useRef, useMemo } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { AiLooksSettings } from '@/components/AiLooksSettings'
import TrialBanner from '@/components/TrialBanner'
import CapacityWidget from '@/components/CapacityWidget'
import BookingCalendar from '@/components/BookingCalendar'
import StaffSchedule from '@/components/StaffSchedule'
import RecentBookings from '@/components/RecentBookings'
import { useBookingsLive, type LiveRow } from '@/lib/bookings-live'
import { useQueryState } from '@/lib/url-state'
import { toAmPm } from '@/lib/time'
import CalendarBlocks from '@/components/CalendarBlocks'
import TimePicker from '@/components/TimePicker'
import { TAB_LIST, tab as tabClass, SEG_TRACK, seg, CHIP, BTN_PRIMARY, BTN_SECONDARY, BTN_MD, BTN_SM } from '@/components/ui'
import FeedbackButton from '@/components/FeedbackButton'
import { AVATAR_BUCKET, avatarPublicUrl, ownerAvatarPath, staffAvatarPath } from '@shared/avatars'
import { CANCEL_WINDOW_OPTIONS, salonSettingsUpdate, settingsSlug } from '@shared/salon-settings'
import { BarChart3 } from 'lucide-react'
import Logo from '@/components/Logo'
import LangToggle from '@/components/LangToggle'
import NewLookBanner from '@/components/NewLookBanner'
import AiLooksBanner from '@/components/AiLooksBanner'
import SalonQr from '@/components/SalonQr'

const APP_URL = 'https://www.noblelink.app'
// Same project the browser client talks to (the old constant stays as the fallback).
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://ecszrloosntejjawlalv.supabase.co'

type Lang = 'en' | 'es'
const DT = {
  en: {
    tabs: { overview: 'Overview', calendar: 'Calendar', staff: 'Staff', services: 'Services', settings: 'Settings' },
    calTabs: { bookings: 'Bookings', blocks: 'Blocks' },
    staffTabs: { members: 'Members', schedule: 'Schedule' },
    signOut: 'Sign out',
    overview: {
      statsLabels: ['Staff members', 'Services', 'Status', 'Trial days left'],
      bookingPage: 'Your booking page',
      bookingPageSub: 'Share this link with clients so they can book online.',
      copyLink: 'Copy link', open: 'Open ↗',
      quickActions: 'Quick actions',
      actions: ['Calendar', '+ Add staff', '+ Add service', 'Settings'],
    },
    checklist: {
      title: 'Get started',
      steps: [
        { label: 'Add your first service', sub: 'e.g. Haircut · 30 min · $25', cta: 'Add service' },
        { label: 'Add a staff member', sub: 'Let clients choose their barber', cta: 'Add staff' },
        { label: 'Share your booking link', sub: 'Copy and send to your clients', cta: 'Copy link' },
      ],
      of: 'of', completed: 'steps completed',
    },
    staff: {
      title: 'Staff', addBtn: '+ Add staff',
      newMember: 'New staff member', editMember: 'Edit staff member',
      namePh: 'Full name', rolePh: 'Specialty (e.g. Barber, Colorist, Nail tech...)',
      add: 'Add', save: 'Save changes', saving: 'Saving...', cancel: 'Cancel',
      noStaff: 'No staff members yet. Add your first barber!',
      scheduleBtn: 'Schedule', editBtn: 'Edit', removeBtn: 'Remove',
      toastAdded: 'Staff member added!', toastUpdated: 'Staff member updated!', toastRemoved: 'Staff member removed.',
      confirmRemove: 'Remove this staff member? Their bookings will remain.',
      limitReached: 'Starter plan allows up to 5 staff members.', upgradeCta: 'Upgrade →',
    },
    services: {
      title: 'Services', addBtn: '+ Add service',
      newService: 'New service', editService: 'Edit service',
      namePh: 'Service name (e.g. Haircut)',
      priceLabel: 'Price ($)', durationLabel: 'Duration (min)',
      add: 'Add', save: 'Save changes', saving: 'Saving...', cancel: 'Cancel',
      noServices: 'No services yet.',
      editBtn: 'Edit', removeBtn: 'Remove',
      toastAdded: 'Service added!', toastUpdated: 'Service updated!', toastRemoved: 'Service removed.',
      confirmRemove: 'Remove this service?',
    },
    settings: {
      title: 'Settings',
      salon: 'Salon', salonName: 'Salon name', bookingUrl: 'Booking URL',
      urlWarning: 'Changing this will break existing links shared with clients.',
      phone: 'Phone', address: 'Address',
      workingHours: 'Working hours', workingHoursSub: 'Sets the booking window for all staff. Changes apply to existing schedules.',
      clientChanges: 'Client changes', clientChangesSub: 'Clients get a Manage booking link in their confirmation and reminder. They can cancel or pick another time themselves until the visit starts. Set hours only if you want changes to close earlier; after that, they are asked to call you.', anytimeHint: '0 = clients can change any time before the visit', hoursBefore: 'hours before the visit', anytime: 'Until the visit starts',
      opensAt: 'Opens at', closesAt: 'Closes at',
      managerProfile: 'Manager profile', yourName: 'Your name',
      socialMedia: 'Social media', socialSub: 'Links appear on your booking page so clients can follow you.',
      save: 'Save all settings', saving: 'Saving...',
      subscription: 'Subscription', plan: 'Plan', status: 'Status', manageBilling: 'Manage billing →',
      toastSaved: 'Settings saved!', toastCopied: 'Link copied!',
      newBooking: 'New booking', newBookings: 'new bookings',
      urlTaken: 'This URL is already taken.',
    },
    upload: { upload: 'Upload photo', uploading: 'Uploading...', remove: 'Remove', hint: 'JPG, PNG, WebP · max 2MB' },
    loading: 'Loading...',
  },
  es: {
    tabs: { overview: 'Resumen', calendar: 'Calendario', staff: 'Personal', services: 'Servicios', settings: 'Ajustes' },
    calTabs: { bookings: 'Reservas', blocks: 'Bloqueos' },
    staffTabs: { members: 'Miembros', schedule: 'Horario' },
    signOut: 'Cerrar sesión',
    overview: {
      statsLabels: ['Miembros del personal', 'Servicios', 'Estado', 'Días de prueba restantes'],
      bookingPage: 'Tu página de reservas',
      bookingPageSub: 'Comparte este enlace con los clientes para que puedan reservar en línea.',
      copyLink: 'Copiar enlace', open: 'Abrir ↗',
      quickActions: 'Acciones rápidas',
      actions: ['Calendario', '+ Agregar personal', '+ Agregar servicio', 'Ajustes'],
    },
    checklist: {
      title: 'Comenzar',
      steps: [
        { label: 'Agrega tu primer servicio', sub: 'ej. Corte · 30 min · $25', cta: 'Agregar servicio' },
        { label: 'Agrega un miembro del personal', sub: 'Deja que los clientes elijan su barbero', cta: 'Agregar personal' },
        { label: 'Comparte tu enlace de reservas', sub: 'Cópialo y envíalo a tus clientes', cta: 'Copiar enlace' },
      ],
      of: 'de', completed: 'pasos completados',
    },
    staff: {
      title: 'Personal', addBtn: '+ Agregar personal',
      newMember: 'Nuevo miembro del personal', editMember: 'Editar miembro del personal',
      namePh: 'Nombre completo', rolePh: 'Especialidad (ej. Barbero, Colorista, Manicurista...)',
      add: 'Agregar', save: 'Guardar cambios', saving: 'Guardando...', cancel: 'Cancelar',
      noStaff: 'Aún no hay personal. ¡Agrega tu primer barbero!',
      scheduleBtn: 'Horario', editBtn: 'Editar', removeBtn: 'Eliminar',
      toastAdded: '¡Miembro agregado!', toastUpdated: '¡Miembro actualizado!', toastRemoved: 'Miembro eliminado.',
      confirmRemove: '¿Eliminar este miembro? Sus reservas se mantendrán.',
      limitReached: 'El plan Starter permite hasta 5 miembros.', upgradeCta: 'Mejorar →',
    },
    services: {
      title: 'Servicios', addBtn: '+ Agregar servicio',
      newService: 'Nuevo servicio', editService: 'Editar servicio',
      namePh: 'Nombre del servicio (ej. Corte de pelo)',
      priceLabel: 'Precio ($)', durationLabel: 'Duración (min)',
      add: 'Agregar', save: 'Guardar cambios', saving: 'Guardando...', cancel: 'Cancelar',
      noServices: 'Aún no hay servicios.',
      editBtn: 'Editar', removeBtn: 'Eliminar',
      toastAdded: '¡Servicio agregado!', toastUpdated: '¡Servicio actualizado!', toastRemoved: 'Servicio eliminado.',
      confirmRemove: '¿Eliminar este servicio?',
    },
    settings: {
      title: 'Ajustes',
      salon: 'Salón', salonName: 'Nombre del salón', bookingUrl: 'URL de reservas',
      urlWarning: 'Cambiar esto romperá los enlaces existentes compartidos con los clientes.',
      phone: 'Teléfono', address: 'Dirección',
      workingHours: 'Horario de trabajo', workingHoursSub: 'Define la ventana de reservas para todo el personal.',
      clientChanges: 'Cambios del cliente', clientChangesSub: 'Los clientes reciben un enlace para gestionar su reserva. Pueden cancelarla o cambiarla hasta que empiece la cita. Elige horas solo si quieres cerrar los cambios antes; después se les pide que llamen.', anytimeHint: '0 = los clientes pueden cambiar en cualquier momento antes de la cita', hoursBefore: 'horas antes de la cita', anytime: 'Hasta que empiece la cita',
      opensAt: 'Abre a las', closesAt: 'Cierra a las',
      managerProfile: 'Perfil del manager', yourName: 'Tu nombre',
      socialMedia: 'Redes sociales', socialSub: 'Los enlaces aparecen en tu página de reservas.',
      save: 'Guardar ajustes', saving: 'Guardando...',
      subscription: 'Suscripción', plan: 'Plan', status: 'Estado', manageBilling: 'Gestionar facturación →',
      toastSaved: '¡Ajustes guardados!', toastCopied: '¡Enlace copiado!',
      newBooking: 'Nueva reserva', newBookings: 'reservas nuevas',
      urlTaken: 'Esta URL ya está en uso.',
    },
    upload: { upload: 'Subir foto', uploading: 'Subiendo...', remove: 'Eliminar', hint: 'JPG, PNG, WebP · máx 2MB' },
    loading: 'Cargando...',
  },
}

interface Org {
  id: string; name: string; slug: string; plan_id: string
  sub_status: string; trial_ends_at: string | null; timezone?: string
  owner_name?: string | null; owner_avatar_url?: string | null
  instagram?: string | null; facebook?: string | null; tiktok?: string | null
  phone?: string | null; address?: string | null
  work_start?: string | null; work_end?: string | null
  salon_code?: string | null // spec 006; undefined until salon_code.sql has run
}
interface Staff { id: string; name: string; role: string; is_active: boolean; avatar_url?: string | null }
interface Service { id: string; name: string; price_cents: number; duration_min: number; is_active: boolean }


function Toast({ message, onClose, ms = 2500 }: { message: string; onClose: () => void; ms?: number }) {
  useEffect(() => { const t = setTimeout(onClose, ms); return () => clearTimeout(t) }, [onClose, ms, message])
  return (
    <div role="status" className="fixed bottom-6 left-1/2 -translate-x-1/2 sm:left-auto sm:right-6 sm:translate-x-0 z-50 bg-surface-inverse text-ink-inverse text-sm font-medium px-4 py-3 rounded-card shadow-overlay flex items-center gap-2.5 animate-fade-in">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-success-on-inverse" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
      {message}
    </div>
  )
}

function Avatar({ name, url, size = 8 }: { name?: string | null; url?: string | null; size?: number }) {
  const initials = name ? name.trim().split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() : '?'
  const sizeClass = `w-${size} h-${size}`
  if (url) return <img src={url} alt={name || ''} className={`${sizeClass} rounded-full object-cover flex-none`} />
  return (
    <div className={`${sizeClass} rounded-full bg-accent flex items-center justify-center flex-none`}>
      <span className="text-on-accent text-xs font-bold">{initials}</span>
    </div>
  )
}

function AvatarUpload({ currentUrl, name, onUploaded, path }: {
  currentUrl?: string | null; name?: string | null
  onUploaded: (url: string) => void; path: string
}) {
  const supabase = createClient()
  const fileRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    const ext = file.name.split('.').pop()
    const filePath = `${path}.${ext}`
    const { error } = await supabase.storage.from(AVATAR_BUCKET).upload(filePath, file, { upsert: true })
    if (!error) onUploaded(avatarPublicUrl(SUPABASE_URL, filePath))
    setUploading(false)
  }

  return (
    <div className="flex items-center gap-3">
      <Avatar name={name} url={currentUrl} size={12} />
      <div>
        <button onClick={() => fileRef.current?.click()} disabled={uploading}
          className={`${BTN_SECONDARY} ${BTN_SM} disabled:bg-surface-muted disabled:text-ink-muted disabled:cursor-not-allowed`}>
          {uploading ? 'Uploading...' : 'Upload photo'}
        </button>
        {currentUrl && <button onClick={() => onUploaded('')} className="ml-2 text-xs text-ink-muted hover:text-danger transition">Remove</button>}
        <p className="text-ink-muted text-[10px] mt-1">JPG, PNG, WebP · max 2MB</p>
        {/* Note: AvatarUpload is reused across contexts; upload labels stay in English */}
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
      </div>
    </div>
  )
}

function OnboardingChecklist({ hasService, hasStaff, hasCopiedLink, onAddService, onAddStaff, onCopyLink, checklist }: {
  hasService: boolean; hasStaff: boolean; hasCopiedLink: boolean
  onAddService: () => void; onAddStaff: () => void; onCopyLink: () => void
  checklist: typeof DT['en']['checklist']
}) {
  const steps = [
    { id: 'service', done: hasService, label: checklist.steps[0].label, sub: checklist.steps[0].sub, action: onAddService, cta: checklist.steps[0].cta },
    { id: 'staff', done: hasStaff, label: checklist.steps[1].label, sub: checklist.steps[1].sub, action: onAddStaff, cta: checklist.steps[1].cta },
    { id: 'link', done: hasCopiedLink, label: checklist.steps[2].label, sub: checklist.steps[2].sub, action: onCopyLink, cta: checklist.steps[2].cta },
  ]
  const doneCount = steps.filter(s => s.done).length
  const pct = Math.round((doneCount / steps.length) * 100)
  if (doneCount === steps.length) return null
  return (
    <div className="bg-surface border border-border rounded-card p-6">
      <div className="flex items-start justify-between mb-4">
        <div><h3 className="font-semibold text-ink">{checklist.title}</h3><p className="text-ink-muted text-xs mt-0.5">{doneCount} {checklist.of} {steps.length} {checklist.completed}</p></div>
        <span className="text-accent-ink text-sm font-bold">{pct}%</span>
      </div>
      <div className="w-full h-1.5 bg-surface-muted rounded-full mb-5 overflow-hidden">
        <div className="h-full bg-accent rounded-full transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>
      <ol className="space-y-3">
        {steps.map((step, i) => (
          <li key={step.id} className={`flex items-center gap-4 rounded-card px-4 py-3 transition ${step.done ? 'opacity-50' : 'bg-surface'}`}>
            <div className={`w-7 h-7 rounded-full flex-none flex items-center justify-center border-2 transition ${step.done ? 'bg-accent border-accent-ink' : 'border-border-control'}`}>
              {step.done ? <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--nb-on-accent)" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg> : <span className="text-ink-muted text-xs font-bold">{i + 1}</span>}
            </div>
            <div className="flex-1 min-w-0">
              <p className={`text-sm font-medium ${step.done ? 'line-through text-ink-muted' : 'text-ink'}`}>{step.label}</p>
              {!step.done && <p className="text-ink-muted text-xs mt-0.5">{step.sub}</p>}
            </div>
            {!step.done && <button onClick={step.action} className={`flex-none ${BTN_SECONDARY} ${BTN_SM}`}>{step.cta} →</button>}
          </li>
        ))}
      </ol>
    </div>
  )
}

const generateSlug = settingsSlug

const PLAN_STAFF_LIMIT: Record<string, number> = { starter: 5, pro: Infinity, business: Infinity }

const COPIED_LINK_KEY = 'noble_onboarding_copied_link'
const TABS = ['overview', 'calendar', 'staff', 'services', 'settings'] as const
type Tab = typeof TABS[number]
const STAFF_TABS = ['members', 'schedule'] as const
type StaffTab = typeof STAFF_TABS[number]
const CALENDAR_TABS = ['bookings', 'blocks'] as const
type CalendarTab = typeof CALENDAR_TABS[number]

export default function Dashboard() {
  const [lang, setLang] = useState<Lang>('en')
  const t = DT[lang]
  const [org, setOrg] = useState<Org | null>(null)
  const [staff, setStaff] = useState<Staff[]>([])
  const [services, setServices] = useState<Service[]>([])
  const [loading, setLoading] = useState(true)
  // Tab, calendar and team views live in the URL (?tab=, ?cal=, ?team=): reload keeps them.
  const [activeTab, setActiveTab] = useQueryState<Tab>('tab', 'overview', TABS)
  const [aiReview, setAiReview] = useState(false)
  const [staffTab, setStaffTab] = useQueryState<StaffTab>('team', 'members', STAFF_TABS)
  const [calendarTab, setCalendarTab] = useQueryState<CalendarTab>('cal', 'bookings', CALENDAR_TABS)
  const [toast, setToast] = useState<string | null>(null)
  const [toastMs, setToastMs] = useState(2500)
  const [hasCopiedLink, setHasCopiedLink] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  // Staff
  const [showAddStaff, setShowAddStaff] = useState(false)
  const [newStaffName, setNewStaffName] = useState('')
  const [newStaffRole, setNewStaffRole] = useState('')
  const [newStaffAvatarUrl, setNewStaffAvatarUrl] = useState('')
  const [newStaffTempId] = useState(() => crypto.randomUUID())
  const [staffSaving, setStaffSaving] = useState(false)
  const [editingStaff, setEditingStaff] = useState<Staff | null>(null)
  const [editStaffName, setEditStaffName] = useState('')
  const [editStaffRole, setEditStaffRole] = useState('')
  const [editStaffAvatarUrl, setEditStaffAvatarUrl] = useState('')
  const [deletingStaffId, setDeletingStaffId] = useState<string | null>(null)

  // Services
  const [showAddService, setShowAddService] = useState(false)
  const [newServiceName, setNewServiceName] = useState('')
  const [newServicePrice, setNewServicePrice] = useState('')
  const [newServiceDuration, setNewServiceDuration] = useState('30')
  const [serviceSaving, setServiceSaving] = useState(false)
  const [editingService, setEditingService] = useState<Service | null>(null)
  const [editServiceName, setEditServiceName] = useState('')
  const [editServicePrice, setEditServicePrice] = useState('')
  const [editServiceDuration, setEditServiceDuration] = useState('30')
  const [deletingServiceId, setDeletingServiceId] = useState<string | null>(null)

  // Settings
  const [settingsName, setSettingsName] = useState('')
  const [settingsSlug, setSettingsSlug] = useState('')
  const [settingsPhone, setSettingsPhone] = useState('')
  const [settingsAddress, setSettingsAddress] = useState('')
  const [settingsOwnerName, setSettingsOwnerName] = useState('')
  const [settingsOwnerAvatarUrl, setSettingsOwnerAvatarUrl] = useState('')
  const [settingsInstagram, setSettingsInstagram] = useState('')
  const [settingsFacebook, setSettingsFacebook] = useState('')
  const [settingsTiktok, setSettingsTiktok] = useState('')
  const [settingsWorkStart, setSettingsWorkStart] = useState('09:00')
  const [settingsWorkEnd, setSettingsWorkEnd] = useState('19:00')
  // Spec 005: null while organizations.cancel_window_hours does not exist (SQL not run) → field hidden.
  const [settingsCancelWindow, setSettingsCancelWindow] = useState<number | null>(null)
  const [settingsSaving, setSettingsSaving] = useState(false)
  const [settingsError, setSettingsError] = useState('')

  useEffect(() => {
    setHasCopiedLink(!!localStorage.getItem(COPIED_LINK_KEY))
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/login'); return }
      if (!user.email_confirmed_at) { router.push('/verify-email'); return }
      const { data: orgData, error: orgError } = await supabase.from('organizations').select('*').eq('owner_id', user.id).maybeSingle()
      // PGRST116 = no rows — genuine new user. Any other error = RLS or DB issue, don't silently redirect.
      if (orgError) { console.error('[dashboard] org query error:', orgError); setLoading(false); return }
      if (!orgData) { router.push('/onboarding'); return }
      setOrg(orgData)
      setSettingsName(orgData.name); setSettingsSlug(orgData.slug)
      setSettingsPhone(orgData.phone || ''); setSettingsAddress(orgData.address || '')
      setSettingsOwnerName(orgData.owner_name || ''); setSettingsOwnerAvatarUrl(orgData.owner_avatar_url || '')
      setSettingsInstagram(orgData.instagram || ''); setSettingsFacebook(orgData.facebook || ''); setSettingsTiktok(orgData.tiktok || '')
      setSettingsWorkStart(orgData.work_start || '09:00'); setSettingsWorkEnd(orgData.work_end || '19:00')
      setSettingsCancelWindow('cancel_window_hours' in orgData && typeof orgData.cancel_window_hours === 'number' ? orgData.cancel_window_hours : null)
      const [{ data: staffData }, { data: servicesData }] = await Promise.all([
        supabase.from('staff').select('*').eq('org_id', orgData.id).eq('is_active', true),
        supabase.from('services').select('*').eq('org_id', orgData.id).eq('is_active', true),
      ])
      setStaff(staffData || []); setServices(servicesData || []); setLoading(false)
    }
    load()
  }, [])


  // Live dashboard (spec 004): new, cancelled and moved bookings appear without a reload.
  const [bookingsVersion, setBookingsVersion] = useState(0)
  const [freshIds, setFreshIds] = useState<ReadonlySet<string>>(new Set())
  const onLive = useCallback(({ added }: { added: LiveRow[] }) => {
    setBookingsVersion(v => v + 1)
    if (!added.length) return
    const first = added[0]
    const when = `${new Date(first.date + 'T00:00:00').toLocaleDateString(lang === 'es' ? 'es-US' : 'en-US', { weekday: 'short', month: 'short', day: 'numeric' })}, ${toAmPm(first.time_slot)}`
    setToastMs(6000)
    setToast(added.length === 1 ? `${t.settings.newBooking}: ${first.client_name}, ${when}` : `${added.length} ${t.settings.newBookings}`)
    setFreshIds(new Set(added.map(r => r.id)))
  }, [lang, t])
  useEffect(() => {
    if (!freshIds.size) return
    const id = setTimeout(() => setFreshIds(new Set()), 8000)
    return () => clearTimeout(id)
  }, [freshIds])
  useBookingsLive(org?.id, onLive)
  const showToast = useCallback((msg: string) => { setToastMs(2500); setToast(msg) }, [])

  async function handleCopy() {
    try { await navigator.clipboard.writeText(bookingUrl); localStorage.setItem(COPIED_LINK_KEY, '1'); setHasCopiedLink(true); showToast(t.settings.toastCopied) }
    catch { showToast(t.settings.toastCopied) }
  }

  async function handleAddStaff() {
    if (!newStaffName.trim() || !org) return
    setStaffSaving(true)
    const { data: { session } } = await supabase.auth.getSession()
    const res = await fetch('/api/staff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${session?.access_token}` },
      body: JSON.stringify({ org_id: org.id, name: newStaffName.trim(), role: newStaffRole.trim(), avatar_url: newStaffAvatarUrl || undefined }),
    })
    const json = await res.json()
    setStaffSaving(false)
    if (!res.ok) {
      if (res.status === 403) showToast(t.staff.limitReached)
      else showToast(json.error ?? 'Something went wrong')
      return
    }
    const { data } = await supabase.from('staff').select('*').eq('org_id', org.id).eq('is_active', true)
    setStaff(data || []); setNewStaffName(''); setNewStaffRole(''); setNewStaffAvatarUrl(''); setShowAddStaff(false)
    showToast(t.staff.toastAdded)
  }

  function openEditStaff(s: Staff) { setEditingStaff(s); setEditStaffName(s.name); setEditStaffRole(s.role); setEditStaffAvatarUrl(s.avatar_url || ''); setShowAddStaff(false) }

  async function handleSaveStaff() {
    if (!editingStaff || !editStaffName.trim()) return
    setStaffSaving(true)
    await supabase.from('staff').update({ name: editStaffName.trim(), role: editStaffRole.trim(), avatar_url: editStaffAvatarUrl || null }).eq('id', editingStaff.id)
    setStaff(prev => prev.map(s => s.id === editingStaff.id ? { ...s, name: editStaffName.trim(), role: editStaffRole.trim(), avatar_url: editStaffAvatarUrl || null } : s))
    setEditingStaff(null); setStaffSaving(false); showToast(t.staff.toastUpdated)
  }

  async function handleDeleteStaff(id: string) {
    if (!confirm(t.staff.confirmRemove)) return
    setDeletingStaffId(id)
    await supabase.from('staff').update({ is_active: false }).eq('id', id)
    setStaff(prev => prev.filter(s => s.id !== id)); setDeletingStaffId(null); showToast(t.staff.toastRemoved)
  }

  async function handleAddService() {
    if (!newServiceName.trim() || !newServicePrice || !org) return
    setServiceSaving(true)
    const price_cents = Math.round(parseFloat(newServicePrice) * 100)
    await supabase.from('services').insert({ org_id: org.id, name: newServiceName.trim(), price_cents, duration_min: parseInt(newServiceDuration), is_active: true })
    const { data } = await supabase.from('services').select('*').eq('org_id', org.id).eq('is_active', true)
    setServices(data || []); setNewServiceName(''); setNewServicePrice(''); setNewServiceDuration('30'); setShowAddService(false); setServiceSaving(false)
    showToast(t.services.toastAdded)
  }

  function openEditService(s: Service) {
    setEditingService(s); setEditServiceName(s.name)
    setEditServicePrice(String((s.price_cents / 100).toFixed(0))); setEditServiceDuration(String(s.duration_min)); setShowAddService(false)
  }

  async function handleSaveService() {
    if (!editingService || !editServiceName.trim() || !editServicePrice) return
    setServiceSaving(true)
    const price_cents = Math.round(parseFloat(editServicePrice) * 100); const duration_min = parseInt(editServiceDuration)
    await supabase.from('services').update({ name: editServiceName.trim(), price_cents, duration_min }).eq('id', editingService.id)
    setServices(prev => prev.map(s => s.id === editingService.id ? { ...s, name: editServiceName.trim(), price_cents, duration_min } : s))
    setEditingService(null); setServiceSaving(false); showToast(t.services.toastUpdated)
  }

  async function handleDeleteService(id: string) {
    if (!confirm(t.services.confirmRemove)) return
    setDeletingServiceId(id)
    await supabase.from('services').update({ is_active: false }).eq('id', id)
    setServices(prev => prev.filter(s => s.id !== id)); setDeletingServiceId(null); showToast(t.services.toastRemoved)
  }

  async function handleSaveSettings() {
    if (!org || !settingsName.trim() || !settingsSlug.trim()) return
    setSettingsSaving(true); setSettingsError('')
    // Same rules as the business app's Settings tab (shared/salon-settings.ts).
    const r = salonSettingsUpdate({
      name: settingsName, slug: settingsSlug, phone: settingsPhone, address: settingsAddress,
      owner_name: settingsOwnerName, owner_avatar_url: settingsOwnerAvatarUrl || null,
      instagram: settingsInstagram, facebook: settingsFacebook, tiktok: settingsTiktok,
      work_start: settingsWorkStart, work_end: settingsWorkEnd, cancel_window_hours: settingsCancelWindow,
    })
    if (!r.ok) { setSettingsError(t.settings.urlTaken); setSettingsSaving(false); return }
    const slug = r.update.slug
    const { error } = await supabase.from('organizations').update(r.update).eq('id', org.id)
    if (error) { setSettingsError(error.message.includes('unique') ? t.settings.urlTaken : error.message); setSettingsSaving(false); return }
    // Propagate new hours to all existing staff working days
    await supabase.from('staff_schedule')
      .update({ work_start: settingsWorkStart, work_end: settingsWorkEnd })
      .eq('org_id', org.id)
      .eq('is_day_off', false)
    setOrg(prev => prev ? {
      ...prev, name: settingsName.trim(), slug,
      phone: settingsPhone.trim() || null, address: settingsAddress.trim() || null,
      owner_name: settingsOwnerName.trim() || null, owner_avatar_url: settingsOwnerAvatarUrl || null,
      instagram: settingsInstagram.trim() || null, facebook: settingsFacebook.trim() || null, tiktok: settingsTiktok.trim() || null,
      work_start: settingsWorkStart, work_end: settingsWorkEnd,
    } : prev)
    setSettingsSlug(slug); setSettingsSaving(false); showToast(t.settings.toastSaved)
  }

  async function handleLogout() { await supabase.auth.signOut(); router.push('/') }

  const days = useMemo(() => {
    if (!org?.trial_ends_at) return null
    // eslint-disable-next-line react-hooks/purity
    return Math.max(0, Math.ceil((new Date(org.trial_ends_at).getTime() - Date.now()) / 86400000))
  }, [org?.trial_ends_at])
  const bookingUrl = `${APP_URL}/salon/${org?.slug}`
  const staffLimit = PLAN_STAFF_LIMIT[org?.plan_id ?? 'starter'] ?? 5
  const atStaffLimit = staff.length >= staffLimit

  if (loading) return (
    <main className="min-h-screen bg-bg flex items-center justify-center">
      <div className="text-accent-ink text-lg tracking-[-0.02em]">{t.loading}</div>
    </main>
  )

  const inputCls = "w-full bg-surface border border-border-control rounded-control px-3 py-2 min-h-[44px] text-ink text-[15px] hover:border-ink-secondary focus:border-focus-ring focus:outline-2 focus:outline-offset-1 focus:outline-focus-ring"

  return (
    <main className="min-h-screen bg-bg text-ink">
      {toast && <Toast message={toast} ms={toastMs} onClose={() => setToast(null)} />}
      <TrialBanner />

      <nav className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-border sticky top-0 bg-surface/95 backdrop-blur z-40">
        <div className="flex items-center gap-3">
          <Logo height={22} tone="light" />
          <span className="text-ink-muted">|</span>
          <span className="text-ink-secondary text-sm hidden sm:inline">{org?.name}</span>
        </div>
        <div className="flex min-w-0 items-center gap-2 sm:gap-4">
          <span className={`${CHIP.replace('inline-flex ', '')} bg-accent-soft text-accent-ink capitalize hidden sm:inline-flex`}>{org?.plan_id} plan</span>
          <div className="hidden sm:flex items-center gap-2.5">
            <Avatar name={org?.owner_name} url={org?.owner_avatar_url} size={8} />
            <div className="hidden md:block">
              <p className="text-ink text-sm font-medium leading-none">{org?.owner_name || 'Manager'}</p>
              <p className="text-accent-ink text-[10px] mt-0.5">Manager</p>
            </div>
          </div>
          <LangToggle lang={lang} onChange={setLang} tone="light" />
          <button onClick={handleLogout} className="whitespace-nowrap text-sm text-ink-muted hover:text-ink transition">{t.signOut}</button>
        </div>
      </nav>

      <div className="max-w-5xl mx-auto px-4 md:px-6 pt-8 pb-24 sm:pb-8">
        {org && activeTab === 'overview' && <AiLooksBanner orgId={org.id} lang={lang} onReview={() => { setAiReview(true); setActiveTab('settings') }} />}
        <NewLookBanner lang={lang} />
        <div role="tablist" className={`${TAB_LIST} mb-8`}>
          {TABS.map(tab => (
            <button key={tab} role="tab" aria-selected={activeTab === tab} onClick={() => setActiveTab(tab)}
              className={tabClass(activeTab === tab)}>
              {t.tabs[tab]}
            </button>
          ))}
        </div>

        {/* ── Overview ── */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <OnboardingChecklist
              hasService={services.length > 0} hasStaff={staff.length > 0} hasCopiedLink={hasCopiedLink}
              onAddService={() => { setActiveTab('services'); setShowAddService(true) }}
              onAddStaff={() => { setActiveTab('staff'); setShowAddStaff(true) }}
              onCopyLink={handleCopy}
              checklist={t.checklist}
            />
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {t.overview.statsLabels.map((label, i) => ({ label, value: [staff.length, services.length, org?.sub_status, days ?? '—'][i] })).map(stat => (
                <div key={stat.label} className="bg-surface border border-border rounded-card p-4 sm:p-5">
                  <div className="text-ink-secondary text-[13px] font-medium mb-2">{stat.label}</div>
                  <div className="text-ink text-[26px] sm:text-[32px] leading-9 font-medium tracking-[-0.02em] tabular-nums capitalize">{String(stat.value)}</div>
                </div>
              ))}
            </div>
            {org && <RecentBookings orgId={org.id} staff={staff} refreshKey={bookingsVersion} highlightIds={freshIds} timezone={org.timezone} />}
            {org && ['pro', 'business'].includes(org.plan_id) ? (
              <CapacityWidget orgId={org.id} refreshKey={bookingsVersion} />
            ) : (
              <div className="bg-surface border border-border rounded-card p-6 flex flex-wrap items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-4">
                  <div className="w-10 h-10 rounded-full bg-accent-soft text-accent-ink flex items-center justify-center flex-none" aria-hidden="true"><BarChart3 size={20} strokeWidth={1.75} /></div>
                  <div>
                    <p className="font-semibold text-ink text-sm">Advanced analytics</p>
                    <p className="text-ink-muted text-xs mt-0.5">Capacity, revenue & staff utilization — Pro feature</p>
                  </div>
                </div>
                <Link href="/billing" className={`flex-none ${BTN_SECONDARY} ${BTN_SM}`}>Upgrade →</Link>
              </div>
            )}
            <div className="bg-surface border border-border rounded-card p-6">
              <h3 className="font-semibold mb-1">{t.overview.bookingPage}</h3>
              <p className="text-ink-muted text-xs mb-3">{t.overview.bookingPageSub}</p>
              <div className="flex flex-col gap-3">
                <code className="bg-surface-muted px-3 py-2.5 rounded-control text-ink text-sm break-all select-all">{bookingUrl}</code>
                <div className="flex gap-3">
                  <button onClick={handleCopy} className={`${BTN_PRIMARY} ${BTN_MD}`}>{t.overview.copyLink}</button>
                  <a href={bookingUrl} target="_blank" rel="noopener noreferrer" className={`${BTN_SECONDARY} ${BTN_MD}`}>{t.overview.open}</a>
                </div>
              </div>
              {org && <SalonQr link={bookingUrl} slug={org.slug} code={org.salon_code} lang={lang} />}
            </div>
            <div className="bg-surface border border-border rounded-card p-6">
              <h3 className="font-semibold mb-4">{t.overview.quickActions}</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[{ label: t.overview.actions[0], action: () => setActiveTab('calendar') }, { label: t.overview.actions[1], action: () => { setActiveTab('staff'); setShowAddStaff(true) } }, { label: t.overview.actions[2], action: () => { setActiveTab('services'); setShowAddService(true) } }, { label: t.overview.actions[3], action: () => setActiveTab('settings') }].map(a => (
                  <button key={a.label} onClick={a.action} className="border border-border-control text-ink-secondary px-4 py-3 rounded-control text-sm hover:border-ink-muted hover:text-ink transition">{a.label}</button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ── Calendar ── */}
        {activeTab === 'calendar' && org && (
          <div className="space-y-4">
            <div className={SEG_TRACK}>
              {CALENDAR_TABS.map(ct => (
                <button key={ct} onClick={() => setCalendarTab(ct)} aria-pressed={calendarTab === ct}
                  className={seg(calendarTab === ct)}>
                  {ct === 'bookings' ? t.calTabs.bookings : t.calTabs.blocks}
                </button>
              ))}
            </div>
            {calendarTab === 'bookings' && <BookingCalendar orgId={org.id} orgTimezone={org.timezone || 'America/New_York'} staff={staff} orgWorkStart={org.work_start || '09:00'} orgWorkEnd={org.work_end || '19:00'} refreshKey={bookingsVersion} />}
            {calendarTab === 'blocks' && <CalendarBlocks orgId={org.id} staff={staff} />}
          </div>
        )}

        {/* ── Staff ── */}
        {activeTab === 'staff' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-lg">{t.staff.title}</h2>
              {staffTab === 'members' && !editingStaff && (
                atStaffLimit
                  ? <span className="text-xs text-ink-muted">{staff.length}/{staffLimit === Infinity ? '∞' : staffLimit} staff</span>
                  : <button onClick={() => { setShowAddStaff(true); setEditingStaff(null) }} className="bg-accent text-on-accent text-sm font-bold px-4 py-2 rounded-control hover:bg-accent-hover transition">{t.staff.addBtn}</button>
              )}
            </div>
            {staffTab === 'members' && atStaffLimit && staffLimit !== Infinity && (
              <div className="flex items-center justify-between bg-warning-soft border border-warning/30 text-warning text-sm px-4 py-3 rounded-card">
                <span>{t.staff.limitReached}</span>
                <Link href="/billing" className="text-xs font-bold text-accent-ink hover:underline whitespace-nowrap ml-3">{t.staff.upgradeCta}</Link>
              </div>
            )}
            <div className={SEG_TRACK}>
              {STAFF_TABS.map(st => (
                <button key={st} onClick={() => setStaffTab(st)} aria-pressed={staffTab === st}
                  className={seg(staffTab === st)}>
                  {st === 'members' ? t.staffTabs.members : t.staffTabs.schedule}
                </button>
              ))}
            </div>
            {staffTab === 'members' && (
              <>
                {showAddStaff && !editingStaff && (
                  <div className="bg-surface border border-border rounded-card p-4 space-y-4">
                    <h3 className="text-sm font-semibold text-accent-ink">{t.staff.newMember}</h3>
                    <AvatarUpload currentUrl={newStaffAvatarUrl} name={newStaffName} path={`staff/tmp-${newStaffTempId}`} onUploaded={url => setNewStaffAvatarUrl(url)} />
                    <input value={newStaffName} onChange={e => setNewStaffName(e.target.value)} className={inputCls} placeholder={t.staff.namePh} />
                    <input value={newStaffRole} onChange={e => setNewStaffRole(e.target.value)} className={inputCls} placeholder={t.staff.rolePh} />
                    <div className="flex gap-2">
                      <button onClick={handleAddStaff} disabled={staffSaving || !newStaffName.trim()} className="bg-accent text-on-accent text-sm font-bold px-4 py-2 rounded-control hover:bg-accent-hover transition disabled:opacity-40">{staffSaving ? t.staff.saving : t.staff.add}</button>
                      <button onClick={() => { setShowAddStaff(false); setNewStaffAvatarUrl('') }} className="border border-border-control text-ink-secondary text-sm px-4 py-2 rounded-control hover:border-ink-muted transition">{t.staff.cancel}</button>
                    </div>
                  </div>
                )}
                {editingStaff && (
                  <div className="bg-surface border border-border rounded-card p-4 space-y-4">
                    <h3 className="text-sm font-semibold text-accent-ink">{t.staff.editMember}</h3>
                    <AvatarUpload currentUrl={editStaffAvatarUrl} name={editStaffName} path={staffAvatarPath(editingStaff.id)} onUploaded={url => setEditStaffAvatarUrl(url)} />
                    <input value={editStaffName} onChange={e => setEditStaffName(e.target.value)} className={inputCls} placeholder={t.staff.namePh} />
                    <input value={editStaffRole} onChange={e => setEditStaffRole(e.target.value)} className={inputCls} placeholder={t.staff.rolePh} />
                    <div className="flex gap-2">
                      <button onClick={handleSaveStaff} disabled={staffSaving || !editStaffName.trim()} className="bg-accent text-on-accent text-sm font-bold px-4 py-2 rounded-control hover:bg-accent-hover transition disabled:opacity-40">{staffSaving ? t.staff.saving : t.staff.save}</button>
                      <button onClick={() => setEditingStaff(null)} className="border border-border-control text-ink-secondary text-sm px-4 py-2 rounded-control hover:border-ink-muted transition">{t.staff.cancel}</button>
                    </div>
                  </div>
                )}
                {staff.length === 0 ? (
                  <div className="bg-surface border border-border rounded-card p-8 text-center text-ink-muted">{t.staff.noStaff}</div>
                ) : (
                  <div className="space-y-2">
                    {staff.map(s => (
                      <div key={s.id} className={`bg-surface border rounded-card px-4 py-3 flex items-center justify-between transition ${editingStaff?.id === s.id ? 'border-border-control' : 'border-border'}`}>
                        <div className="flex items-center gap-3">
                          <Avatar name={s.name} url={s.avatar_url} size={10} />
                          <div><div className="font-medium">{s.name}</div><div className="text-ink-muted text-xs">{s.role || '—'}</div></div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button onClick={() => setStaffTab('schedule')} className={`${BTN_SECONDARY} ${BTN_SM}`}>{t.staff.scheduleBtn}</button>
                          <button onClick={() => openEditStaff(s)} className={`${BTN_SECONDARY} ${BTN_SM}`}>{t.staff.editBtn}</button>
                          <button onClick={() => handleDeleteStaff(s.id)} disabled={deletingStaffId === s.id} className={`${BTN_SECONDARY} ${BTN_SM} text-danger hover:bg-danger-soft disabled:bg-surface-muted disabled:text-ink-muted`}>{deletingStaffId === s.id ? '...' : t.staff.removeBtn}</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
            {staffTab === 'schedule' && org && <StaffSchedule orgId={org.id} staff={staff} />}
          </div>
        )}

        {/* ── Services ── */}
        {activeTab === 'services' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-lg">{t.services.title}</h2>
              {!editingService && <button onClick={() => { setShowAddService(true); setEditingService(null) }} className="bg-accent text-on-accent text-sm font-bold px-4 py-2 rounded-control hover:bg-accent-hover transition">{t.services.addBtn}</button>}
            </div>
            {showAddService && !editingService && (
              <div className="bg-surface border border-border rounded-card p-4 space-y-3">
                <h3 className="text-sm font-semibold text-accent-ink">{t.services.newService}</h3>
                <input value={newServiceName} onChange={e => setNewServiceName(e.target.value)} className={inputCls} placeholder={t.services.namePh} />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div><label className="text-xs text-ink-secondary mb-1 block">{t.services.priceLabel}</label><input value={newServicePrice} onChange={e => setNewServicePrice(e.target.value)} type="number" min="0" step="0.01" className={inputCls} placeholder="25" /></div>
                  <div><label className="text-xs text-ink-secondary mb-1 block">{t.services.durationLabel}</label><select value={newServiceDuration} onChange={e => setNewServiceDuration(e.target.value)} className={inputCls}>{[15,30,45,60,90,120].map(m=><option key={m} value={m}>{m} min</option>)}</select></div>
                </div>
                <div className="flex gap-2">
                  <button onClick={handleAddService} disabled={serviceSaving || !newServiceName.trim() || !newServicePrice} className="bg-accent text-on-accent text-sm font-bold px-4 py-2 rounded-control hover:bg-accent-hover transition disabled:opacity-40">{serviceSaving ? t.services.saving : t.services.add}</button>
                  <button onClick={() => setShowAddService(false)} className="border border-border-control text-ink-secondary text-sm px-4 py-2 rounded-control hover:border-ink-muted transition">{t.services.cancel}</button>
                </div>
              </div>
            )}
            {editingService && (
              <div className="bg-surface border border-border rounded-card p-4 space-y-3">
                <h3 className="text-sm font-semibold text-accent-ink">{t.services.editService}</h3>
                <input value={editServiceName} onChange={e => setEditServiceName(e.target.value)} className={inputCls} placeholder={t.services.namePh} />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div><label className="text-xs text-ink-secondary mb-1 block">{t.services.priceLabel}</label><input value={editServicePrice} onChange={e => setEditServicePrice(e.target.value)} type="number" min="0" step="0.01" className={inputCls} placeholder="25" /></div>
                  <div><label className="text-xs text-ink-secondary mb-1 block">{t.services.durationLabel}</label><select value={editServiceDuration} onChange={e => setEditServiceDuration(e.target.value)} className={inputCls}>{[15,30,45,60,90,120].map(m=><option key={m} value={m}>{m} min</option>)}</select></div>
                </div>
                <div className="flex gap-2">
                  <button onClick={handleSaveService} disabled={serviceSaving || !editServiceName.trim() || !editServicePrice} className="bg-accent text-on-accent text-sm font-bold px-4 py-2 rounded-control hover:bg-accent-hover transition disabled:opacity-40">{serviceSaving ? t.services.saving : t.services.save}</button>
                  <button onClick={() => setEditingService(null)} className="border border-border-control text-ink-secondary text-sm px-4 py-2 rounded-control hover:border-ink-muted transition">{t.services.cancel}</button>
                </div>
              </div>
            )}
            {services.length === 0 ? (
              <div className="bg-surface border border-border rounded-card p-8 text-center text-ink-muted">{t.services.noServices}</div>
            ) : (
              <div className="space-y-2">
                {services.map(s => (
                  <div key={s.id} className={`bg-surface border rounded-card px-4 py-3 flex items-center justify-between transition ${editingService?.id === s.id ? 'border-border-control' : 'border-border'}`}>
                    <div><div className="font-medium">{s.name}</div><div className="text-ink-muted text-xs">{s.duration_min} min</div></div>
                    <div className="flex items-center gap-3">
                      <span className="text-accent-ink font-semibold">${(s.price_cents / 100).toFixed(0)}</span>
                      <button onClick={() => openEditService(s)} className={`${BTN_SECONDARY} ${BTN_SM}`}>{t.services.editBtn}</button>
                      <button onClick={() => handleDeleteService(s.id)} disabled={deletingServiceId === s.id} className={`${BTN_SECONDARY} ${BTN_SM} text-danger hover:bg-danger-soft disabled:bg-surface-muted disabled:text-ink-muted`}>{deletingServiceId === s.id ? '...' : t.services.removeBtn}</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Settings ── */}
        {activeTab === 'settings' && (
          <div className="space-y-4 max-w-lg">
            <h2 className="font-semibold text-lg">{t.settings.title}</h2>

            {/* Salon */}
            <div className="bg-surface border border-border rounded-card p-6 space-y-4">
              <h3 className="text-sm font-semibold text-ink-secondary uppercase tracking-wide">{t.settings.salon}</h3>
              <div>
                <label className="text-sm text-ink-secondary mb-1 block">{t.settings.salonName}</label>
                <input value={settingsName} onChange={e => { setSettingsName(e.target.value); setSettingsSlug(generateSlug(e.target.value)) }} className={inputCls} />
              </div>
              <div>
                <label className="text-sm text-ink-secondary mb-1 block">{t.settings.bookingUrl}</label>
                <div className="flex items-center bg-surface border border-border-control rounded-control overflow-hidden focus-within:border-accent-ink">
                  <span className="text-ink-muted text-xs px-2 sm:px-3 py-2 border-r border-border whitespace-nowrap">noblelink.app/salon/</span>
                  <input value={settingsSlug} onChange={e => setSettingsSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-'))} className="flex-1 min-w-0 bg-transparent px-2 sm:px-3 py-2 text-ink text-sm outline-none font-mono" />
                </div>
                <p className="text-ink-muted text-xs mt-1">{t.settings.urlWarning}</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-sm text-ink-secondary mb-1 block">{t.settings.phone}</label>
                  <input value={settingsPhone} onChange={e => setSettingsPhone(e.target.value)} className={inputCls} placeholder="+1 (555) 000-0000" type="tel" />
                </div>
                <div>
                  <label className="text-sm text-ink-secondary mb-1 block">{t.settings.address}</label>
                  <input value={settingsAddress} onChange={e => setSettingsAddress(e.target.value)} className={inputCls} placeholder="123 Main St, City" />
                </div>
              </div>
            </div>

            {/* Working hours */}
            <div className="bg-surface border border-border rounded-card p-6 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-ink-secondary uppercase tracking-wide">{t.settings.workingHours}</h3>
                <p className="text-ink-muted text-xs mt-1">{t.settings.workingHoursSub}</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm text-ink-secondary mb-2 block">{t.settings.opensAt}</label>
                  <TimePicker value={settingsWorkStart} onChange={setSettingsWorkStart} />
                </div>
                <div>
                  <label className="text-sm text-ink-secondary mb-2 block">{t.settings.closesAt}</label>
                  <TimePicker value={settingsWorkEnd} onChange={setSettingsWorkEnd} />
                </div>
              </div>
            </div>

            {/* Client changes (spec 005) */}
            {settingsCancelWindow !== null && (
              <div className="bg-surface border border-border rounded-card p-6 space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-ink-secondary uppercase tracking-wide">{t.settings.clientChanges}</h3>
                  <p className="text-ink-muted text-xs mt-1">{t.settings.clientChangesSub}</p>
                </div>
                <label className="flex items-center gap-3 text-sm text-ink-secondary">
                  <select value={settingsCancelWindow} onChange={e => setSettingsCancelWindow(Number(e.target.value))} className={`${inputCls.replace("w-full", "w-28")}`} aria-label={t.settings.clientChanges}>
                    {[...new Set([...CANCEL_WINDOW_OPTIONS, settingsCancelWindow])].sort((a, b) => a - b).map(h => <option key={h} value={h}>{h === 0 ? t.settings.anytime : h}</option>)}
                  </select>
                  {settingsCancelWindow !== 0 && <span>{t.settings.hoursBefore}</span>}
                </label>
                <p className="text-ink-muted text-xs">{t.settings.anytimeHint}</p>
              </div>
            )}

            {/* Manager profile */}
            <div className="bg-surface border border-border rounded-card p-6 space-y-4">
              <h3 className="text-sm font-semibold text-ink-secondary uppercase tracking-wide">{t.settings.managerProfile}</h3>
              <AvatarUpload currentUrl={settingsOwnerAvatarUrl} name={settingsOwnerName} path={ownerAvatarPath(org?.id ?? '')} onUploaded={url => setSettingsOwnerAvatarUrl(url)} />
              <div>
                <label className="text-sm text-ink-secondary mb-1 block">{t.settings.yourName}</label>
                <input value={settingsOwnerName} onChange={e => setSettingsOwnerName(e.target.value)} className={inputCls} placeholder="John Smith" />
              </div>
            </div>

            {/* Social media */}
            <div className="bg-surface border border-border rounded-card p-6 space-y-4">
              <h3 className="text-sm font-semibold text-ink-secondary uppercase tracking-wide">{t.settings.socialMedia}</h3>
              <p className="text-ink-muted text-xs -mt-2">{t.settings.socialSub}</p>
              <div>
                <label className="text-sm text-ink-secondary mb-1 flex items-center gap-1.5 block"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" className="text-ink-muted"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg>Instagram</label>
                <input value={settingsInstagram} onChange={e => setSettingsInstagram(e.target.value)} className={inputCls} placeholder="https://instagram.com/yoursalon" />
              </div>
              <div>
                <label className="text-sm text-ink-secondary mb-1 flex items-center gap-1.5 block"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" className="text-ink-muted"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>Facebook</label>
                <input value={settingsFacebook} onChange={e => setSettingsFacebook(e.target.value)} className={inputCls} placeholder="https://facebook.com/yoursalon" />
              </div>
              <div>
                <label className="text-sm text-ink-secondary mb-1 flex items-center gap-1.5 block"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.69a8.16 8.16 0 004.77 1.52V6.76a4.85 4.85 0 01-1-.07z"/></svg>TikTok</label>
                <input value={settingsTiktok} onChange={e => setSettingsTiktok(e.target.value)} className={inputCls} placeholder="https://tiktok.com/@yoursalon" />
              </div>
            </div>

            {settingsError && <div className="text-danger text-sm bg-danger-soft border border-danger/30 rounded-control px-3 py-2">{settingsError}</div>}
            <button onClick={handleSaveSettings} disabled={settingsSaving || !settingsName.trim() || !settingsSlug.trim()} className="w-full bg-accent text-on-accent font-bold px-4 py-3 rounded-control hover:bg-accent-hover transition text-sm disabled:bg-surface-muted disabled:text-ink-muted disabled:cursor-not-allowed">{settingsSaving ? t.settings.saving : t.settings.save}</button>
            {org && <AiLooksSettings orgId={org.id} lang={lang} autoAsk={aiReview} />}
            <div className="bg-surface border border-border rounded-card p-6">
              <h3 className="font-semibold mb-3">{t.settings.subscription}</h3>
              <p className="text-ink-secondary text-sm mb-4">{t.settings.plan}: <span className="text-ink capitalize">{org?.plan_id}</span> · {t.settings.status}: <span className="text-ink capitalize">{org?.sub_status}</span></p>
              <Link href="/billing" className={`${BTN_SECONDARY} ${BTN_MD}`}>{t.settings.manageBilling}</Link>
            </div>
          </div>
        )}
      </div>
      <FeedbackButton />
    </main>
  )
}
