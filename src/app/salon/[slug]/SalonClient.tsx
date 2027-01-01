'use client'
import { useState, useEffect, useMemo, useRef } from 'react'
import Image from 'next/image'
import { createClient } from '@/lib/supabase'
import { toAmPm, salonNow } from '@/lib/time'
import { readParam, writeParams } from '@/lib/url-state'
import { planRestore, stateToQuery } from '@/lib/salon-url'
import { AiLookEntry, showsAiEntry, type AiLookChoice } from './AiLook'
import { attachAiLook } from '@/lib/ai-looks/attach-client'
import GetTheApp from '@/components/GetTheApp'
import { displayPhone, telHref } from '@/lib/phone-display'

function avatarUrl(url: string): string {
  return url
}

// Visual layer (spec 002, stage 6): system components on the neutral light base. Every accent comes
// from the four --nb-salon-* vars (Noble graphite by default, the barber's brand_color when set).
const S_FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring'
const S_BTN_PRIMARY = `inline-flex items-center justify-center gap-2 rounded-control font-semibold bg-salon-accent text-salon-on-accent hover:bg-salon-accent-hover transition-[background-color,transform] duration-150 active:scale-[0.98] disabled:opacity-50 ${S_FOCUS}`
const S_CARD = 'rounded-card border border-border bg-surface'
const S_OPTION = `w-full bg-surface rounded-card border border-border hover:border-salon-accent hover:bg-surface-hover transition-colors duration-150 active:scale-[0.99] ${S_FOCUS}`
const S_INPUT = 'w-full rounded-control border border-border-control bg-surface px-4 text-base sm:text-[15px] text-ink placeholder:text-ink-muted min-h-[52px] outline-none focus:border-salon-accent-ink transition-colors'
// Phones: a clear secondary button (48px, 16px text, full width) so it is easy to hit. ≥640px: the quiet text link.
const S_BACK = `inline-flex w-full items-center justify-center min-h-[48px] px-4 rounded-control border border-border-control bg-surface text-base font-semibold text-ink hover:bg-surface-hover transition-colors sm:w-auto sm:min-h-[44px] sm:px-1 sm:py-2 sm:border-0 sm:bg-transparent sm:text-sm sm:font-medium sm:text-ink-muted sm:hover:bg-transparent sm:hover:text-ink ${S_FOCUS}`
const S_LABEL = 'block text-sm font-medium text-ink mb-2'
const S_H2 = 'text-[22px] leading-7 font-semibold tracking-[-0.01em] text-ink'
const S_SUB = 'text-sm text-ink-muted mt-1'
const S_OVERLINE = 'text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted'

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : (parts[0] ?? '').slice(0, 2)).toUpperCase()
}

/** Salon logo: initials on salon-accent until the barber uploads a logo (spec 002). */
function SalonMark({ name, size }: { name: string; size: 'sm' | 'lg' }) {
  return (
    <div aria-hidden="true" className={`flex-none flex items-center justify-center bg-salon-accent text-salon-on-accent font-semibold ${
      size === 'lg' ? 'mx-auto w-[72px] h-[72px] rounded-card text-2xl border-4 border-surface' : 'w-8 h-8 rounded-slot text-xs'}`}>
      {initials(name)}
    </div>
  )
}

interface Org {
  id: string; name: string; slug: string
  phone?: string | null; address?: string | null; timezone?: string
  instagram?: string | null; facebook?: string | null; tiktok?: string | null; telegram?: string | null
}
interface Staff { id: string; name: string; role: string; avatar_url?: string | null }
interface Service { id: string; name: string; price_cents: number; duration_min: number }
interface DaySchedule {
  day_of_week: number; is_day_off: boolean
  work_start: string | null; work_end: string | null
  break_start: string | null; break_end: string | null
}
interface CalendarBlock { staff_id: string | null; start_time: string; end_time: string; type?: string }
interface InitialBooking { master_id: string; date: string; time_slot: string; duration_min: number | null }
interface Props { org: Org; staff: Staff[]; services: Service[]; initialBookings?: InitialBooking[] }

const TRANSLATIONS = {
  en: {
    onlineBooking: 'Online booking',
    salonSetup: 'This salon is still getting set up. Check back soon.',
    bookOnline: 'Book online →',
    services: 'Services',
    min: 'min',
    moreServices: (n: number) => `+${n} more services →`,
    ourTeam: 'Our team',
    noStaff: 'No staff added yet',
    noServices: 'No services added yet',
    ownerWillAdd: 'The salon owner will add information soon.',
    chooseService: 'Choose a service',
    serviceSubtitle: 'What can we do for you today?',
    chooseSpecialist: 'Choose a specialist',
    specialistSubtitle: "Pick who you'd like to work with",
    pickDateTime: 'Pick a date & time',
    withSpecialist: (name: string) => `with ${name}`,
    chooseWhen: 'Choose when to come in',
    today: 'TODAY',
    stepLabels: ['Service', 'Barber', 'Time', 'Confirm'],
    stepOf: (n: number, total: number) => `Step ${n} of ${total}`,
    selectDate: 'Select a date to see available times',
    loadingAvail: 'Loading availability…',
    noOpenings: 'No openings this day',
    tryDifferent: 'Try a different date or specialist',
    openings: (n: number) => `${n} ${n === 1 ? 'opening' : 'openings'} available`,
    allTaken: 'All slots are taken — try another date',
    unavailable: 'Unavailable',
    back: '← Back',
    continue: 'Continue →',
    confirmBooking: 'Confirm your booking',
    confirmSubtitle: 'Almost done — just a few details',
    specialist: 'Specialist',
    service: 'Service',
    price: 'Price',
    date: 'Date',
    time: 'Time',
    yourName: 'Your name',
    phone: 'Phone',
    email: 'Email',
    emailOptional: 'optional — for confirmation',
    namePlaceholder: 'John Smith',
    phonePlaceholder: '+1 (555) 000-0000',
    emailPlaceholder: 'your@email.com',
    smsConsent: 'I agree to receive SMS reminders about my appointment. Reply STOP to opt out.',
    emailNotice: 'You will receive a confirmation by email and SMS reminder before your appointment.',
    confirmBtn: 'Confirm booking →',
    bookingProgress: 'Booking…',
    youreBooked: "You're booked!",
    lookForward: 'We look forward to seeing you',
    confirmationSent: (email: string) => `Confirmation sent to ${email}`,
    bookAnother: 'Book another appointment',
    fillRequired: 'Please fill in all required fields',
    invalidPhone: 'Please enter a valid phone number',
    slotTaken: 'This slot was just taken. Please choose another time.',
    somethingWrong: 'Something went wrong. Please try again.',
    locale: 'en-US',
  },
  es: {
    onlineBooking: 'Reserva en línea',
    salonSetup: 'El salón está configurándose. Vuelve pronto.',
    bookOnline: 'Reservar →',
    services: 'Servicios',
    min: 'min',
    moreServices: (n: number) => `+${n} más servicios →`,
    ourTeam: 'Nuestro equipo',
    noStaff: 'Sin personal aún',
    noServices: 'Sin servicios aún',
    ownerWillAdd: 'El dueño del salón agregará información pronto.',
    chooseService: 'Elige un servicio',
    serviceSubtitle: '¿Qué podemos hacer por ti hoy?',
    chooseSpecialist: 'Elige un especialista',
    specialistSubtitle: 'Selecciona con quién te gustaría trabajar',
    pickDateTime: 'Elige fecha y hora',
    withSpecialist: (name: string) => `con ${name}`,
    chooseWhen: 'Elige cuándo venir',
    today: 'HOY',
    stepLabels: ['Servicio', 'Barbero', 'Hora', 'Confirmar'],
    stepOf: (n: number, total: number) => `Paso ${n} de ${total}`,
    selectDate: 'Selecciona una fecha para ver los horarios disponibles',
    loadingAvail: 'Cargando disponibilidad…',
    noOpenings: 'Sin disponibilidad este día',
    tryDifferent: 'Prueba otra fecha o especialista',
    openings: (n: number) => `${n} ${n === 1 ? 'horario disponible' : 'horarios disponibles'}`,
    allTaken: 'Todos los horarios están ocupados — prueba otra fecha',
    unavailable: 'No disponible',
    back: '← Volver',
    continue: 'Continuar →',
    confirmBooking: 'Confirma tu reserva',
    confirmSubtitle: 'Casi listo — solo unos datos',
    specialist: 'Especialista',
    service: 'Servicio',
    price: 'Precio',
    date: 'Fecha',
    time: 'Hora',
    yourName: 'Tu nombre',
    phone: 'Teléfono',
    email: 'Email',
    emailOptional: 'opcional — para confirmación',
    namePlaceholder: 'Juan García',
    phonePlaceholder: '+1 (555) 000-0000',
    emailPlaceholder: 'tu@email.com',
    smsConsent: 'Acepto recibir recordatorios por SMS sobre mi cita. Responde STOP para cancelar.',
    emailNotice: 'Recibirás una confirmación por correo y un recordatorio por SMS antes de tu cita.',
    confirmBtn: 'Confirmar reserva →',
    bookingProgress: 'Reservando…',
    youreBooked: '¡Reservado!',
    lookForward: 'Esperamos verte pronto',
    confirmationSent: (email: string) => `Confirmación enviada a ${email}`,
    bookAnother: 'Hacer otra reserva',
    fillRequired: 'Por favor completa todos los campos requeridos',
    invalidPhone: 'Por favor ingresa un número de teléfono válido',
    slotTaken: 'Este horario acaba de ser tomado. Por favor elige otro.',
    somethingWrong: 'Algo salió mal. Por favor intenta de nuevo.',
    locale: 'es-ES',
  },
} as const

type Lang = keyof typeof TRANSLATIONS

// BUG-15 FIX: Use UTC-based date string to avoid timezone drift
function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}

const DEFAULT_WORK_START = '09:00'
const DEFAULT_WORK_END = '19:00'
// 2026-12-26 fix: "today" is the salon's calendar day, computed when needed. The old module-level
// constant froze the first day at module load (a tab left open overnight still started yesterday), and
// used the browser's timezone. Dates stay local-midnight Date objects of the salon's Y-M-D, so getDay(),
// toDateStr() and toDateString() keep working unchanged.
const DATES_14 = (todayYmd: string) => Array.from({ length: 14 }, (_, i) => {
  const [y, m, d] = todayYmd.split('-').map(Number); return new Date(y, m - 1, d + i)
})

function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number); return h * 60 + m
}
function toTimeStr(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

// Expand DB bookings into all 30-min sub-slots they occupy.
// Normalises time_slot to HH:MM (DB may return HH:MM:SS if column is `time` type).
function expandBookedSlots(rows: { time_slot: string; duration_min?: number | null }[]): string[] {
  const result: string[] = []
  for (const b of rows) {
    const raw = (b.time_slot ?? '').slice(0, 5)
    const startMin = toMinutes(raw)
    const dur = b.duration_min ?? 30
    for (let m = startMin; m < startMin + dur; m += 30) {
      result.push(toTimeStr(m))
    }
  }
  return result
}

// BUG-05 FIX: compare block using UTC date string, not local browser date
function isSlotBlocked(dateStr: string, slotMin: number, slotEndMin: number, staffId: string, blocks: CalendarBlock[]): boolean {
  return blocks.some(b => {
    if (b.type === 'full_day') return false
    if (b.staff_id !== null && b.staff_id !== staffId) return false
    const bs = new Date(b.start_time); const be = new Date(b.end_time)
    // Date check uses UTC (BUG-05). Time check uses LOCAL hours — slot times come from
    // local work schedule strings ("09:00"), so comparing against UTC hours would be wrong.
    const bsMin = bs.getHours() * 60 + bs.getMinutes()
    const beMin = be.getHours() * 60 + be.getMinutes()
    const bd = `${bs.getUTCFullYear()}-${String(bs.getUTCMonth()+1).padStart(2,'0')}-${String(bs.getUTCDate()).padStart(2,'0')}`
    return bd === dateStr && slotMin < beMin && slotEndMin > bsMin
  })
}

// BUG-08 FIX: validate break times — if invalid, ignore break
function buildSlots(
  date: Date,
  schedule: DaySchedule | null,
  bookedSlots: string[],
  serviceDuration: number,
  blocks: CalendarBlock[],
  staffId: string,
  tz?: string | null
): { time: string; available: boolean }[] {
  if (schedule?.is_day_off) return []
  const ds = toDateStr(date)
  const hasFullDayBlock = blocks.some(b => {
    if (b.type !== 'full_day') return false
    if (b.staff_id !== null && b.staff_id !== staffId) return false
    const bs = new Date(b.start_time)
    // Use local date parts — consistent with toDateStr(date) which also uses local parts
    const bd = `${bs.getFullYear()}-${String(bs.getMonth()+1).padStart(2,'0')}-${String(bs.getDate()).padStart(2,'0')}`
    return bd === ds
  })
  if (hasFullDayBlock) return []
  const wsMin = toMinutes(schedule?.work_start || DEFAULT_WORK_START)
  const weMin = toMinutes(schedule?.work_end || DEFAULT_WORK_END)

  // BUG-08: validate break — ignore if break_start >= break_end or outside work hours
  const rawBsMin = schedule?.break_start ? toMinutes(schedule.break_start) : null
  const rawBeMin = schedule?.break_end ? toMinutes(schedule.break_end) : null
  const validBreak = rawBsMin !== null && rawBeMin !== null &&
    rawBsMin < rawBeMin && rawBsMin >= wsMin && rawBeMin <= weMin
  const bsMin = validBreak ? rawBsMin : null
  const beMin = validBreak ? rawBeMin : null

  const now = salonNow(tz); const isToday = toDateStr(date) === now.ymd
  if (ds < now.ymd) return [] // a past day (e.g. still selected in a tab left open overnight)
  const cutoff = isToday ? now.minutes : -1
  const slots: { time: string; available: boolean }[] = []
  for (let min = wsMin; min + serviceDuration <= weMin; min += 30) {
    const end = min + serviceDuration
    if (isToday && min <= cutoff) continue
    if (bsMin !== null && beMin !== null && min < beMin && end > bsMin) continue
    const time = toTimeStr(min)
    const available = !isSlotBlocked(ds, min, end, staffId, blocks) && !bookedSlots.includes(time)
    slots.push({ time, available })
  }
  return slots
}

// BUG-13 FIX: basic phone validation
function isValidPhone(p: string): boolean {
  return p.replace(/\D/g, '').length >= 7
}

const COUNTRIES = [
  { code: 'US', dial: '+1',   flag: '🇺🇸' },
  { code: 'CA', dial: '+1',   flag: '🇨🇦' },
  { code: 'GB', dial: '+44',  flag: '🇬🇧' },
  { code: 'AU', dial: '+61',  flag: '🇦🇺' },
  { code: 'UA', dial: '+380', flag: '🇺🇦' },
  { code: 'DE', dial: '+49',  flag: '🇩🇪' },
  { code: 'FR', dial: '+33',  flag: '🇫🇷' },
  { code: 'ES', dial: '+34',  flag: '🇪🇸' },
  { code: 'IT', dial: '+39',  flag: '🇮🇹' },
  { code: 'PL', dial: '+48',  flag: '🇵🇱' },
  { code: 'NL', dial: '+31',  flag: '🇳🇱' },
  { code: 'PT', dial: '+351', flag: '🇵🇹' },
  { code: 'MX', dial: '+52',  flag: '🇲🇽' },
  { code: 'BR', dial: '+55',  flag: '🇧🇷' },
  { code: 'AR', dial: '+54',  flag: '🇦🇷' },
  { code: 'TR', dial: '+90',  flag: '🇹🇷' },
  { code: 'AE', dial: '+971', flag: '🇦🇪' },
  { code: 'SA', dial: '+966', flag: '🇸🇦' },
  { code: 'IN', dial: '+91',  flag: '🇮🇳' },
  { code: 'CN', dial: '+86',  flag: '🇨🇳' },
  { code: 'JP', dial: '+81',  flag: '🇯🇵' },
  { code: 'KR', dial: '+82',  flag: '🇰🇷' },
  { code: 'ZA', dial: '+27',  flag: '🇿🇦' },
  { code: 'NG', dial: '+234', flag: '🇳🇬' },
]

function detectCountryCode(): string {
  try {
    const country = (navigator.language || '').split('-')[1]?.toUpperCase() ?? ''
    return COUNTRIES.find(c => c.code === country)?.code ?? 'US'
  } catch { return 'US' }
}

function AvatarPlaceholder({ size = 48 }: { size?: number }) {
  return (
    <div style={{ width: size, height: size }} className="rounded-full bg-surface-muted border border-border text-ink-muted flex items-center justify-center flex-none">
      <svg width={size * 0.45} height={size * 0.45} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
      </svg>
    </div>
  )
}

function ChevronRight() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="text-ink-muted" aria-hidden="true">
      <polyline points="9 18 15 12 9 6"/>
    </svg>
  )
}

function Spinner({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg className={`animate-spin text-salon-accent-ink ${className}`} aria-hidden="true" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeDasharray="30 70"/>
    </svg>
  )
}

function LangToggle({ lang, onChange, inBar = false }: { lang: Lang; onChange: (l: Lang) => void; inBar?: boolean }) {
  // Phones: floating pill in the corner. Desktop (≥1024px): a plain segment inside the top bar.
  return (
    <div role="group" aria-label="Language" className={inBar
      ? 'hidden lg:flex items-center gap-0.5 rounded-full border border-border bg-surface-muted p-[3px]'
      : 'fixed top-3 right-3 z-[9999] flex lg:hidden items-center gap-0.5 rounded-full border border-border bg-surface p-[3px] shadow-overlay'}>
      {(['en', 'es'] as Lang[]).map(l => (
        <button
          key={l}
          onClick={() => onChange(l)}
          aria-pressed={lang === l}
          className={`min-h-[36px] min-w-[40px] rounded-full px-3 text-xs font-semibold uppercase tracking-[0.06em] transition-colors cursor-pointer ${S_FOCUS} ${
            lang === l ? 'bg-salon-accent text-salon-on-accent' : 'text-ink-muted hover:text-ink'}`}>
          {l}
        </button>
      ))}
    </div>
  )
}

function SalonFooter({ org }: { org: Org }) {
  const instagram = org.instagram?.trim()
  const tiktok = org.tiktok?.trim()
  const telegram = org.telegram?.trim()
  const phone = org.phone?.trim()
  const address = org.address?.trim()
  const hasSocial = !!(instagram || tiktok || telegram)
  const hasContact = !!(phone || address)
  return (
    <footer className="bg-surface border-t border-border mt-auto lg:hidden">
      <div className="max-w-lg mx-auto px-6 py-10 text-center space-y-5">
        <p className="font-semibold text-ink">{org.name}</p>
        {hasContact && (
          <div className="flex flex-col items-center gap-2">
            {address && (
              <a href={`https://maps.apple.com/?q=${encodeURIComponent(address)}`} target="_blank" rel="noopener noreferrer" className={`text-ink-muted hover:text-ink text-sm flex items-center gap-1.5 transition-colors underline-offset-2 hover:underline rounded-check ${S_FOCUS}`}>
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                {address}
              </a>
            )}
            {phone && (
              <a href={telHref(phone)} className={`text-ink-muted hover:text-ink text-sm flex items-center gap-1.5 tabular-nums transition-colors rounded-check ${S_FOCUS}`}>
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 13a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.6 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.91 9.91a16 16 0 0 0 6.1 6.1l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
                {displayPhone(phone)}
              </a>
            )}
          </div>
        )}
        {hasSocial && (
          <div className="flex items-center justify-center gap-3">
            {instagram && (
              <a href={instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram"
                className={`w-11 h-11 rounded-full border border-border bg-surface hover:bg-surface-hover flex items-center justify-center text-ink-secondary hover:text-ink transition-colors active:scale-95 ${S_FOCUS}`}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg>
              </a>
            )}
            {tiktok && (
              <a href={tiktok} target="_blank" rel="noopener noreferrer" aria-label="TikTok"
                className={`w-11 h-11 rounded-full border border-border bg-surface hover:bg-surface-hover flex items-center justify-center text-ink-secondary hover:text-ink transition-colors active:scale-95 ${S_FOCUS}`}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.69a8.16 8.16 0 004.77 1.52V6.76a4.85 4.85 0 01-1-.07z"/></svg>
              </a>
            )}
            {telegram && (
              <a href={telegram} target="_blank" rel="noopener noreferrer" aria-label="Telegram"
                className={`w-11 h-11 rounded-full border border-border bg-surface hover:bg-surface-hover flex items-center justify-center text-ink-secondary hover:text-ink transition-colors active:scale-95 ${S_FOCUS}`}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/></svg>
              </a>
            )}
          </div>
        )}
        <p className="text-ink-muted text-xs">Powered by <span className="font-semibold">noblelink</span></p>
      </div>
    </footer>
  )
}

// Desktop (≥1024px) footer: a thin full-width bar like the top bar, salon left, Noble right.
function SalonFooterBar({ org }: { org: Org }) {
  const address = org.address?.trim()
  return (
    <footer className="hidden lg:flex flex-none mt-auto items-center justify-between gap-6 h-12 px-8 bg-surface border-t border-border text-xs text-ink-muted">
      <p className="truncate">
        © {new Date().getFullYear()} <span className="font-semibold text-ink-secondary">{org.name}</span>
        {address && <> · <a href={`https://maps.apple.com/?q=${encodeURIComponent(address)}`} target="_blank" rel="noopener noreferrer" className={`hover:text-ink underline-offset-2 hover:underline rounded-check ${S_FOCUS}`}>{address}</a></>}
      </p>
      <p className="flex-none">Powered by <span className="font-semibold text-ink-secondary">noblelink</span></p>
    </footer>
  )
}

function LoadingState() {
  return (
    <main className="min-h-screen bg-bg">
      <div className="bg-surface border-b border-border">
        <div className="h-28 bg-salon-accent-soft" />
        <div className="max-w-lg mx-auto px-6 pb-8 -mt-9 text-center motion-safe:animate-pulse space-y-3">
          <div className="w-[72px] h-[72px] mx-auto rounded-card bg-surface-muted border-4 border-surface" />
          <div className="h-7 w-44 mx-auto rounded-full bg-surface-muted" />
          <div className="h-4 w-28 mx-auto rounded-full bg-surface-muted" />
          <div className="h-[52px] w-48 mx-auto mt-6 rounded-control bg-surface-muted" />
        </div>
      </div>
      <div className="max-w-lg mx-auto px-4 pt-4 space-y-3">
        <div className={`${S_CARD} p-5`}>
          <div className="motion-safe:animate-pulse space-y-3">
            <div className="h-3 w-20 rounded-full bg-surface-muted" />
            {[1,2,3].map(i => (
              <div key={i} className="h-14 rounded-control bg-surface-muted" />
            ))}
          </div>
        </div>
      </div>
    </main>
  )
}

// BUG-02 + BUG-04 FIX: no TTL-based cache — always fresh fetch on date select.
// Cache key maps to: undefined (never fetched) | null (in-flight) | string[] (loaded)
type SlotCache = Record<string, string[] | null>

export default function SalonClient({ org, staff, services, initialBookings }: Props) {
  const [step, setStep] = useState<'hero'|'staff'|'service'|'time'|'confirm'|'done'>('hero')
  const [selectedStaff, setSelectedStaff] = useState<Staff | null>(null)
  const [selectedService, setSelectedService] = useState<Service | null>(null)
  const [selectedDate, setSelectedDate] = useState<Date | null>(null)
  // Recomputed every render, so a page left open overnight moves on to the new day.
  const salonToday = salonNow(org.timezone).ymd
  const [selectedTime, setSelectedTime] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [phoneLocal, setPhoneLocal] = useState('')
  const [countryCode, setCountryCode] = useState('US')
  const [phoneError, setPhoneError] = useState('')
  const [clientEmail, setClientEmail] = useState('')
  const [smsConsent, setSmsConsent] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [pageLoading, setPageLoading] = useState(true)
  const [scheduleMap, setScheduleMap] = useState<Record<string, DaySchedule[]>>({})
  const [vacationMap, setVacationMap] = useState<Record<string, { date_from: string; date_to: string }[]>>({})
  // Seed from server-fetched bookings so slots are correct on first render (no client query needed).
  const [bookedSlotsMap, setBookedSlotsMap] = useState<SlotCache>(() => {
    if (!initialBookings?.length) return {}
    const map: SlotCache = {}
    for (const b of initialBookings) {
      const key = `${b.master_id}_${b.date}`
      const existing = (map[key] as string[]) || []
      const raw = (b.time_slot ?? '').slice(0, 5)
      const startMin = toMinutes(raw)
      const dur = b.duration_min ?? 30
      const slots: string[] = []
      for (let m = startMin; m < startMin + dur; m += 30) slots.push(toTimeStr(m))
      map[key] = [...new Set([...existing, ...slots])]
    }
    return map
  })
  // Tracks sub-slots booked in this browser session. Merged into allSlots so
  // just-booked slots are immediately unavailable even if API lags behind.
  const [localBookedSlots, setLocalBookedSlots] = useState<Record<string, string[]>>({})
  const [blocks, setBlocks] = useState<CalendarBlock[]>([])
  const [lang, setLang] = useState<Lang>('en')
  // Spec 003: optional AI look (not used by the booking submit yet; attach comes in PR 5).
  const [aiLook, setAiLook] = useState<AiLookChoice | null>(null)
  const supabase = createClient()

  const t = TRANSLATIONS[lang]

  useEffect(() => { const t = setTimeout(() => setPageLoading(false), 300); return () => clearTimeout(t) }, [])
  useEffect(() => { setCountryCode(detectCountryCode()) }, [])

  const countryDial = COUNTRIES.find(c => c.code === countryCode)?.dial ?? '+1'
  const localDigits = phoneLocal.replace(/\D/g, '')
  // Strip trunk prefix 0 for non-US/CA numbers (e.g., UA 0671234567 + +380 → +380671234567, not +3800671234567)
  const phone = countryDial + (countryDial !== '+1' && localDigits.startsWith('0') ? localDigits.slice(1) : localDigits)

  useEffect(() => {
    supabase.from('calendar_blocks').select('staff_id,start_time,end_time,type')
      .eq('org_id', org.id).gte('end_time', new Date().toISOString())
      .then(({ data }) => setBlocks(data || []))
  }, [org.id])

  useEffect(() => {
    if (!selectedStaff) return
    const sid = selectedStaff.id
    // BUG-11 FIX: scheduleMap caches per staff — acceptable since schedule changes rarely
    // and user can refresh page for fresh data
    if (scheduleMap[sid] !== undefined) return
    Promise.all([
      supabase.from('staff_schedule').select('*').eq('staff_id', sid),
      supabase.from('vacation_blocks').select('date_from,date_to').eq('staff_id', sid),
    ]).then(([{ data: sched }, { data: vac }]) => {
      setScheduleMap(prev => ({ ...prev, [sid]: sched || [] }))
      setVacationMap(prev => ({ ...prev, [sid]: vac || [] }))
    })
  }, [selectedStaff])

  // Background refresh: keeps slot data fresh when navigating dates.
  // Initial data already seeded from server (initialBookings prop), so this
  // only shows a loading spinner for dates not yet in cache.
  useEffect(() => {
    if (!selectedStaff || !selectedDate) return
    const sid = selectedStaff.id
    const ds = toDateStr(selectedDate)
    const key = `${sid}_${ds}`

    // Only skip if currently in-flight (null)
    if (bookedSlotsMap[key] === null) return

    // If server already seeded this key, keep data visible while re-fetching
    const hasExistingData = Array.isArray(bookedSlotsMap[key])
    if (!hasExistingData) {
      setBookedSlotsMap(prev => ({ ...prev, [key]: null }))
    }

    const query = supabase.rpc('booked_slots', { p_master_id: sid, p_date: ds })
    Promise.resolve(query).then(({ data }) => {
      const dbBooked = expandBookedSlots(data ?? [])
      setBookedSlotsMap(prev => {
        const local = Array.isArray(prev[key]) ? (prev[key] as string[]) : []
        return { ...prev, [key]: [...new Set([...dbBooked, ...local])] }
      })
    }).catch(() => {
      if (!hasExistingData) {
        setBookedSlotsMap(prev => ({ ...prev, [key]: [] }))
      }
    })
  }, [selectedStaff, selectedDate])

  function isVacationDate(staffId: string, date: Date) {
    const ds = toDateStr(date)
    return (vacationMap[staffId]||[]).some(v => ds >= v.date_from && ds <= v.date_to)
  }
  function getScheduleForDate(staffId: string, date: Date): DaySchedule | null {
    return (scheduleMap[staffId]||[]).find(s => s.day_of_week === date.getDay()) || null
  }
  function isDateUnavailable(staffId: string, date: Date) {
    if (isVacationDate(staffId, date)) return true
    const s = getScheduleForDate(staffId, date)
    return s !== null && s.is_day_off
  }

  function getCacheKey() {
    if (!selectedStaff || !selectedDate) return null
    return `${selectedStaff.id}_${toDateStr(selectedDate)}`
  }

  // Derived from cache — no separate slotsLoading state needed (BUG-09 FIX)
  const slotsLoading = useMemo(() => {
    const key = getCacheKey()
    if (!key || !selectedDate) return false
    return bookedSlotsMap[key] === undefined || bookedSlotsMap[key] === null
  }, [bookedSlotsMap, selectedStaff, selectedDate])

  const allSlots = useMemo(() => {
    const key = getCacheKey()
    if (!key || slotsLoading || !selectedService || !selectedDate || !selectedStaff) return []
    // Merge API booked slots with locally-tracked slots from this session.
    // This guarantees just-booked slots stay unavailable even if API lags.
    const apiBooked = (bookedSlotsMap[key] as string[]) || []
    const localBooked = localBookedSlots[key] || []
    const combinedBooked = localBooked.length ? [...new Set([...apiBooked, ...localBooked])] : apiBooked
    return buildSlots(
      selectedDate,
      getScheduleForDate(selectedStaff.id, selectedDate),
      combinedBooked,
      selectedService.duration_min,
      blocks,
      selectedStaff.id,
      org.timezone
    )
  }, [bookedSlotsMap, localBookedSlots, selectedStaff, selectedDate, selectedService, blocks, slotsLoading, org.timezone])

  const freeCount = useMemo(() => allSlots.filter(s => s.available).length, [allSlots])

  // ── State in the URL (2026-12-26): reload or a shared link reopens the same step and choices.
  // No personal data in the URL; contact fields are kept in sessionStorage for this tab only.
  const urlRestored = useRef(false)
  const recheckSlot = useRef(false)
  const contactKey = `nb_contact_${org.slug}`
  useEffect(() => {
    const plan = planRestore(
      { step: readParam('step'), svc: readParam('svc'), staff: readParam('staff'), date: readParam('date'), time: readParam('time') },
      { serviceIds: services.map(s => s.id), staffIds: staff.map(s => s.id), todayYmd: salonNow(org.timezone).ymd },
    )
    /* eslint-disable react-hooks/set-state-in-effect */
    if (plan.step !== 'hero') {
      setSelectedService(services.find(s => s.id === plan.svc) ?? null)
      setSelectedStaff(staff.find(s => s.id === plan.staff) ?? null)
      if (plan.date) { const [y, m, d] = plan.date.split('-').map(Number); setSelectedDate(new Date(y, m - 1, d)) }
      setSelectedTime(plan.time)
      setStep(plan.step)
      recheckSlot.current = !!plan.date
    }
    try {
      const c = JSON.parse(sessionStorage.getItem(contactKey) || 'null')
      if (c && typeof c === 'object') {
        if (typeof c.name === 'string') setName(c.name)
        if (typeof c.phoneLocal === 'string') setPhoneLocal(c.phoneLocal)
        if (typeof c.countryCode === 'string' && COUNTRIES.some(x => x.code === c.countryCode)) setCountryCode(c.countryCode)
        if (typeof c.clientEmail === 'string') setClientEmail(c.clientEmail)
      }
    } catch { /* storage blocked: nothing to restore */ }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Mirror the choices into the URL (after the restore above has landed).
  useEffect(() => {
    if (!urlRestored.current) { urlRestored.current = true; return }
    writeParams(stateToQuery({ step, svc: selectedService?.id, staff: selectedStaff?.id, date: selectedDate ? toDateStr(selectedDate) : null, time: selectedTime }))
  }, [step, selectedService, selectedStaff, selectedDate, selectedTime])

  // Contact fields: this tab only, cleared once the booking is done.
  useEffect(() => {
    try {
      if (step === 'done') sessionStorage.removeItem(contactKey)
      else if (name || phoneLocal || clientEmail) sessionStorage.setItem(contactKey, JSON.stringify({ name, phoneLocal, countryCode, clientEmail }))
    } catch { /* storage blocked */ }
  }, [name, phoneLocal, countryCode, clientEmail, step, contactKey])

  // A restored day/time may be gone by now (day off, vacation, slot taken): step back to picking a time.
  useEffect(() => {
    if (!recheckSlot.current || !selectedStaff || !selectedDate) return
    if (scheduleMap[selectedStaff.id] === undefined || slotsLoading) return
    recheckSlot.current = false
    /* eslint-disable react-hooks/set-state-in-effect */
    if (isDateUnavailable(selectedStaff.id, selectedDate)) { setSelectedDate(null); setSelectedTime(null); if (step === 'confirm') setStep('time'); return }
    if (selectedTime && !allSlots.some(s => s.time === selectedTime && s.available)) { setSelectedTime(null); if (step === 'confirm') setStep('time') }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [scheduleMap, slotsLoading, allSlots, selectedStaff, selectedDate, selectedTime, step]) // eslint-disable-line react-hooks/exhaustive-deps

  const hasStaff = staff.length > 0
  const hasServices = services.length > 0

  function handleBookCTA() {
    if (!hasStaff) return
    setStep('service')
  }
  function handleSelectStaff(m: Staff) { setSelectedStaff(m); setStep('time') }
  function handleSelectService(s: Service) {
    setSelectedService(s)
    if (staff.length === 1) { setSelectedStaff(staff[0]); setStep('time') }
    else setStep('staff')
  }

  function handleSelectDate(d: Date) {
    if (!selectedStaff) return
    // Do NOT delete cache — useEffect re-fetches fresh data on every selectedDate change.
    // Deleting would wipe locally-cached booked slots (breaking "Book another" flow).
    setSelectedDate(d)
    setSelectedTime(null)
  }

  async function handleConfirm() {
    if (!selectedStaff || !selectedService || !selectedDate || !selectedTime || !name || !phone) {
      setError(t.fillRequired); return
    }
    // BUG-13 FIX: phone validation
    if (!isValidPhone(phone)) { setPhoneError(t.invalidPhone); return }
    setPhoneError('')
    setSubmitting(true); setError('')
    try {
      const ds = toDateStr(selectedDate)
      // Spec 001: the server checks the slot, takes price/duration from the service and
      // converts the salon-local time to UTC. The browser no longer writes bookings itself.
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          org_id: org.id, master_id: selectedStaff.id, service_id: selectedService.id,
          date: ds, time: selectedTime,
          client_name: name.trim(), client_phone: phone,
          // BUG-14 FIX: only send email if it looks valid
          client_email: clientEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail) ? clientEmail.trim() : null,
          sms_consent: smsConsent,
        }),
      })
      if (!res.ok) {
        const payload = await res.json().catch(() => ({})) as { code?: string; error?: string }
        // BUG-03: slot taken (by a parallel booking, a block or the schedule) -> back to time picker
        if (res.status === 409) {
          setError(t.slotTaken)
          const key = `${selectedStaff.id}_${ds}`
          const { data } = await supabase.rpc('booked_slots', { p_master_id: selectedStaff.id, p_date: ds })
          setBookedSlotsMap(prev => ({ ...prev, [key]: expandBookedSlots(data ?? []) }))
          setSelectedTime(null); setStep('time'); return
        }
        throw new Error(payload.error || t.somethingWrong)
      }
      // Spec 003: attach the chosen AI look to the new booking (only with share consent; best effort).
      void attachAiLook(aiLook, ((await res.json().catch(() => ({}))) as { id?: unknown }).id)
      setAiLook(null) // one look per booking: "Book another" starts clean
      // After booking: update BOTH caches so the slot is immediately unavailable.
      // bookedSlotsMap drives slotsLoading, localBookedSlots survives API overwrites.
      const bookedKey = `${selectedStaff.id}_${ds}`
      const newSubSlots = expandBookedSlots([{ time_slot: selectedTime, duration_min: selectedService.duration_min }])
      setBookedSlotsMap(prev => ({
        ...prev,
        [bookedKey]: [...new Set([...((prev[bookedKey] as string[]) || []), ...newSubSlots])]
      }))
      setLocalBookedSlots(prev => ({
        ...prev,
        [bookedKey]: [...new Set([...(prev[bookedKey] || []), ...newSubSlots])]
      }))
      setStep('done')
    } catch (e) { setError(e instanceof Error ? e.message : t.somethingWrong) }
    finally { setSubmitting(false) }
  }

  function resetBooking() {
    // DO NOT delete cache — preserve booked slots so "Book another" shows correct state
    setStep('hero'); setSelectedStaff(null); setSelectedService(null)
    setSelectedDate(null); setSelectedTime(null)
    setName(''); setPhoneLocal(''); setPhoneError(''); setClientEmail(''); setSmsConsent(false); setError('')
  }

  if (pageLoading) return <LoadingState />

  // ─── Done screen ──────────────────────────────────────────────────────────
  if (step === 'done') return (
    <main className="min-h-screen bg-bg flex flex-col">
      <div className="bg-surface border-b border-border px-6 py-4">
        <div className="max-w-lg mx-auto flex items-center justify-center gap-2.5">
          <SalonMark name={org.name} size="sm" />
          <p className="font-semibold text-ink truncate">{org.name}</p>
        </div>
      </div>
      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <div className={`${S_CARD} p-6 sm:p-8 max-w-sm w-full text-center`}>
          <div className="w-16 h-16 bg-success-soft text-success rounded-full flex items-center justify-center mx-auto mb-5">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
          </div>
          <h1 className="text-2xl font-semibold tracking-[-0.01em] text-ink mb-1">{t.youreBooked}</h1>
          <p className="text-ink-muted text-sm mb-6">{t.lookForward}</p>

          <div className="bg-surface-muted rounded-card p-5 text-sm text-left space-y-3 mb-6">
            <div className="flex justify-between items-center">
              <span className="text-ink-muted">{t.specialist}</span>
              <span className="font-semibold text-ink">{selectedStaff?.name}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-ink-muted">{t.service}</span>
              <span className="font-semibold text-ink">{selectedService?.name}</span>
            </div>
            <div className="h-px bg-border"/>
            <div className="flex justify-between items-center">
              <span className="text-ink-muted">{t.date}</span>
              <span className="font-semibold text-ink">
                {selectedDate?.toLocaleDateString(t.locale, {weekday:'short',day:'numeric',month:'long'})}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-ink-muted">{t.time}</span>
              <span className="font-semibold text-salon-accent-ink text-base">{toAmPm(selectedTime ?? '')}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-ink-muted">{t.price}</span>
              <span className="font-semibold text-ink">${((selectedService?.price_cents ?? 0)/100).toFixed(0)}</span>
            </div>
          </div>

          {clientEmail && (
            <p className="text-ink-secondary text-sm mb-5 bg-surface-muted rounded-control px-4 py-2.5">
              {t.confirmationSent(clientEmail)}
            </p>
          )}
          <button
            onClick={resetBooking}
            className={`${S_BTN_PRIMARY} w-full h-[52px] text-[15px]`}>
            {t.bookAnother}
          </button>
          <GetTheApp className="mt-4" />
        </div>
      </div>
      <SalonFooter org={org} />
      <SalonFooterBar org={org} />
    </main>
  )

  const isHero = step === 'hero'

  return (
    <main className="min-h-screen bg-bg flex flex-col">
      <LangToggle lang={lang} onChange={setLang} />

      {/* ─── Desktop top bar (≥1024px): salon left, contacts right ─────────── */}
      <header className="hidden lg:flex sticky top-0 z-40 flex-none items-center justify-between gap-6 h-[72px] px-8 bg-surface border-b border-border">
        <div className="flex items-center gap-3 min-w-0">
          <SalonMark name={org.name} size="sm" />
          <div className="min-w-0">
            <p className="font-semibold text-ink text-[17px] leading-6 truncate">{org.name}</p>
            {org.address?.trim() && (
              <a href={`https://maps.apple.com/?q=${encodeURIComponent(org.address.trim())}`} target="_blank" rel="noopener noreferrer" className={`block text-ink-muted hover:text-ink text-xs leading-4 truncate underline-offset-2 hover:underline rounded-check ${S_FOCUS}`}>
                {org.address.trim()}
              </a>
            )}
          </div>
        </div>
        <div className="flex items-center gap-5 flex-none text-sm">
          {org.phone?.trim() && (
            <a href={telHref(org.phone)} className={`text-ink-secondary hover:text-ink tabular-nums rounded-check ${S_FOCUS}`}>{displayPhone(org.phone)}</a>
          )}
          {org.instagram?.trim() && (
            <a href={org.instagram.trim()} target="_blank" rel="noopener noreferrer" aria-label="Instagram" title="Instagram"
              className={`inline-flex items-center justify-center w-8 h-8 -mx-1.5 text-ink-muted hover:text-ink transition-colors rounded-check ${S_FOCUS}`}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" /><circle cx="12" cy="12" r="4.25" /><circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
              </svg>
            </a>
          )}
          <span className="inline-flex items-center gap-2 bg-surface-muted text-ink-secondary text-xs font-medium px-3 py-1 rounded-full">
            <span className="w-1.5 h-1.5 bg-success rounded-full" />
            {t.onlineBooking}
          </span>
          <LangToggle lang={lang} onChange={setLang} inBar />
        </div>
      </header>

      {/* ─── Header ─────────────────────────────────────────────────────── */}
      <div className={`bg-surface border-b border-border ${isHero ? 'pb-8 lg:hidden' : 'pl-4 pr-28 py-2 lg:hidden'}`}>
        {isHero ? (
          <div>
            <div aria-hidden="true" className="h-28 sm:h-36 bg-salon-accent-soft" />
            <div className="max-w-lg mx-auto px-6 -mt-9 text-center">
            <SalonMark name={org.name} size="lg" />
            <div className="inline-flex items-center gap-2 bg-surface-muted text-ink-secondary text-xs font-medium px-3 py-1 rounded-full mt-4 mb-3">
              <span className="w-1.5 h-1.5 bg-success rounded-full"/>
              {t.onlineBooking}
            </div>
            <h1 className="text-[28px] sm:text-[34px] leading-tight font-semibold tracking-[-0.02em] text-ink mb-2">{org.name}</h1>
            {org.address?.trim() && (
              <a href={`https://maps.apple.com/?q=${encodeURIComponent(org.address.trim())}`} target="_blank" rel="noopener noreferrer" className={`text-ink-muted hover:text-ink text-sm mb-1 flex w-fit mx-auto items-center justify-center gap-1.5 transition-colors underline-offset-2 hover:underline rounded-check ${S_FOCUS}`}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                {org.address.trim()}
              </a>
            )}
            {!hasStaff || !hasServices ? (
              <div className="mt-6 bg-surface-muted text-ink-secondary text-sm px-5 py-3.5 rounded-card inline-block">
                {t.salonSetup}
              </div>
            ) : (
              <button
                onClick={handleBookCTA}
                className={`${S_BTN_PRIMARY} mt-6 w-full sm:w-auto h-[52px] px-10 text-[15px]`}>
                {t.bookOnline}
              </button>
            )}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 max-w-lg mx-auto min-h-[48px]">
            <button
              onClick={resetBooking}
              aria-label={t.back}
              className={`text-ink-secondary hover:text-ink hover:bg-surface-hover transition-colors rounded-control -ml-2 min-h-[48px] min-w-[48px] sm:-ml-1 sm:min-h-[44px] sm:min-w-[44px] flex items-center justify-center ${S_FOCUS}`}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>
            </button>
            <span className="contents lg:hidden">
              <SalonMark name={org.name} size="sm" />
              <p className="font-semibold text-ink truncate">{org.name}</p>
            </span>
          </div>
        )}
      </div>

      {/* ─── Hero cards ─────────────────────────────────────────────────── */}
      {isHero && hasStaff && hasServices && (
        <div className="max-w-lg mx-auto w-full px-4 pt-4 pb-10 space-y-3 lg:pt-8 lg:pb-4">

          {/* AI consultant entry: the page opens here, so it must be visible on first load */}
          {showsAiEntry(step) && <AiLookEntry slug={org.slug} salonName={org.name} lang={lang} value={aiLook} onChange={setAiLook} />}

          {/* Services preview */}
          <div className={`${S_CARD} overflow-hidden`}>
            <div className="px-5 pt-4 pb-3 border-b border-border">
              <h2 className={S_OVERLINE}>{t.services}</h2>
            </div>
            <div className="divide-y divide-border">
              {services.slice(0,5).map(s => (
                <button
                  key={s.id}
                  onClick={() => handleSelectService(s)}
                  className={`w-full flex items-center justify-between px-5 py-4 min-h-[60px] hover:bg-surface-hover transition-colors text-left ${S_FOCUS} focus-visible:-outline-offset-2`}>
                  <div>
                    <div className="font-medium text-ink text-[15px]">{s.name}</div>
                    <div className="text-ink-muted text-sm mt-0.5">{s.duration_min} {t.min}</div>
                  </div>
                  <div className="flex items-center gap-3 flex-none">
                    <span className="font-semibold text-ink">${(s.price_cents/100).toFixed(0)}</span>
                    <ChevronRight />
                  </div>
                </button>
              ))}
              {services.length > 5 && (
                <button
                  onClick={handleBookCTA}
                  className={`w-full px-5 py-3.5 min-h-[48px] text-sm text-salon-accent-ink font-semibold hover:bg-surface-hover transition-colors text-center ${S_FOCUS} focus-visible:-outline-offset-2`}>
                  {t.moreServices(services.length - 5)}
                </button>
              )}
            </div>
          </div>

          {/* Team preview */}
          {staff.length > 0 && (
            <div className={`${S_CARD} overflow-hidden`}>
              <div className="px-5 pt-4 pb-3 border-b border-border">
                <h2 className={S_OVERLINE}>{t.ourTeam}</h2>
              </div>
              <div className="flex gap-3 md:gap-5 px-3 md:px-5 py-4 md:py-5 overflow-x-auto">
                {staff.map(m => (
                  <button
                    key={m.id}
                    onClick={() => { handleSelectService(services[0] ?? services[0]); }}
                    className={`flex flex-col items-center gap-2 flex-none rounded-control p-1 ${S_FOCUS}`}>
                    {m.avatar_url
                      ? <Image src={avatarUrl(m.avatar_url)} alt={m.name} width={64} height={64} className="w-16 h-16 rounded-full object-cover border border-border" />
                      : <AvatarPlaceholder size={64} />
                    }
                    <span className="text-sm font-medium text-ink whitespace-nowrap">{m.name.split(' ')[0]}</span>
                    <span className="text-xs text-ink-muted -mt-1.5 whitespace-nowrap">{m.role}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Desktop: the hero block is replaced by the top bar, so Book online sits under the lists */}
      {isHero && hasStaff && hasServices && (
        <div className="hidden lg:block max-w-lg mx-auto w-full px-4 pb-10">
          <button onClick={handleBookCTA} className={`${S_BTN_PRIMARY} w-full h-[52px] text-[15px]`}>
            {t.bookOnline}
          </button>
        </div>
      )}

      {isHero && (!hasStaff || !hasServices) && (
        <div className="max-w-lg mx-auto w-full px-4 pt-4 pb-10">
          <div className={`${S_CARD} p-10 text-center`}>
            <p className="font-semibold text-ink mb-1">{!hasStaff ? t.noStaff : t.noServices}</p>
            <p className="text-ink-muted text-sm">{t.ownerWillAdd}</p>
          </div>
        </div>
      )}

      {/* ─── Booking steps ───────────────────────────────────────────────── */}
      {!isHero && (
        <div className="flex-1 max-w-lg mx-auto w-full px-4 py-6">

          {/* Booking stepper (visual only; steps follow `step`) */}
          {(() => {
            const order = ['service','staff','time','confirm'] as const
            const currentIdx = order.indexOf(step as typeof order[number])
            return (
              <ol className="flex items-center gap-2 mb-7" aria-label={t.stepOf(currentIdx + 1, order.length)}>
                {order.map((s, i) => {
                  const done = currentIdx > i
                  const current = currentIdx === i
                  return (
                    <li key={s} className="contents">
                      {i > 0 && <span aria-hidden="true" className={`flex-1 min-w-3 h-0.5 rounded-full ${done || current ? 'bg-salon-accent' : 'bg-border'}`} />}
                      <span className={`flex items-center gap-1.5 text-[13px] leading-[18px] whitespace-nowrap ${current ? 'text-ink font-semibold' : 'text-ink-muted font-medium'}`} aria-current={current ? 'step' : undefined}>
                        <span className={`grid place-items-center w-6 h-6 rounded-full border-[1.5px] text-xs font-semibold tabular-nums ${
                          current ? 'bg-salon-accent border-salon-accent text-salon-on-accent'
                            : done ? 'bg-salon-accent-soft border-salon-accent-ink text-salon-accent-ink'
                            : 'bg-surface border-border-control text-ink-muted'
                        }`}>
                          {done
                            ? <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
                            : i + 1}
                        </span>
                        <span className={current ? '' : 'max-sm:sr-only'}>{t.stepLabels[i]}</span>
                      </span>
                    </li>
                  )
                })}
              </ol>
            )
          })()}

          {/* Summary bar */}
          {(selectedStaff || selectedService || selectedTime) && (
            <div className={`${S_CARD} px-4 py-3 mb-5 flex flex-wrap gap-x-3 gap-y-1 text-sm`}>
              {selectedService && (
                <span className="font-semibold text-ink">{selectedService.name}</span>
              )}
              {selectedService && (
                <span className="text-salon-accent-ink font-semibold">${(selectedService.price_cents/100).toFixed(0)}</span>
              )}
              {selectedStaff && (
                <span className="text-ink-muted">· {selectedStaff.name}</span>
              )}
              {selectedDate && selectedTime && (
                <span className="text-ink-muted">· <strong className="font-semibold text-ink">{selectedDate.toLocaleDateString(t.locale,{day:'numeric',month:'short'})} at {toAmPm(selectedTime)}</strong></span>
              )}
            </div>
          )}

          {/* ── Step: Service ── */}
          {step === 'service' && (
            <section>
              <div className="mb-5">
                <h2 className={S_H2}>{t.chooseService}</h2>
                <p className={S_SUB}>{t.serviceSubtitle}</p>
              </div>
              {showsAiEntry(step) && <AiLookEntry slug={org.slug} salonName={org.name} lang={lang} value={aiLook} onChange={setAiLook} />}
              <div className="space-y-2">
                {services.map(s => (
                  <button
                    key={s.id}
                    onClick={() => handleSelectService(s)}
                    className={`${S_OPTION} px-4 py-3.5 min-h-[64px] flex items-center justify-between`}>
                    <div className="text-left">
                      <div className="font-medium text-ink text-[15px]">{s.name}</div>
                      <div className="text-ink-muted text-sm mt-0.5">{s.duration_min} {t.min}</div>
                    </div>
                    <div className="flex items-center gap-3 flex-none">
                      <span className="font-semibold text-ink text-base">${(s.price_cents/100).toFixed(0)}</span>
                      <ChevronRight />
                    </div>
                  </button>
                ))}
              </div>
              <button
                onClick={resetBooking}
                className={`mt-5 ${S_BACK}`}>
                {t.back}
              </button>
            </section>
          )}

          {/* ── Step: Staff ── */}
          {step === 'staff' && (
            <section>
              <div className="mb-5">
                <h2 className={S_H2}>{t.chooseSpecialist}</h2>
                <p className={S_SUB}>{t.specialistSubtitle}</p>
              </div>
              <div className="space-y-2">
                {staff.map(m => (
                  <button
                    key={m.id}
                    onClick={() => handleSelectStaff(m)}
                    className={`${S_OPTION} px-4 py-3 flex items-center gap-4`}>
                    {m.avatar_url
                      ? <Image src={avatarUrl(m.avatar_url)} alt={m.name} width={56} height={56} className="w-14 h-14 rounded-full object-cover flex-none border border-border" />
                      : <AvatarPlaceholder size={56} />
                    }
                    <div className="flex-1 text-left">
                      <div className="font-medium text-ink text-[15px]">{m.name}</div>
                      <div className="text-ink-muted text-sm mt-0.5">{m.role}</div>
                    </div>
                    <ChevronRight />
                  </button>
                ))}
              </div>
              <button
                onClick={() => setStep('service')}
                className={`mt-5 ${S_BACK}`}>
                {t.back}
              </button>
            </section>
          )}

          {/* ── Step: Time ── */}
          {step === 'time' && (
            <section>
              <div className="mb-5">
                <h2 className={S_H2}>{t.pickDateTime}</h2>
                <p className={S_SUB}>
                  {selectedStaff ? t.withSpecialist(selectedStaff.name) : t.chooseWhen}
                </p>
              </div>

              {/* Date strip */}
              <div className="flex gap-2 overflow-x-auto pb-2 mb-5 -mx-4 px-4 scrollbar-none">
                {DATES_14(salonToday).map(d => {
                  const isSel = selectedDate?.toDateString() === d.toDateString()
                  const unavail = selectedStaff ? isDateUnavailable(selectedStaff.id, d) : false
                  const isToday = toDateStr(d) === salonToday
                  return (
                    <button
                      key={d.toISOString()}
                      onClick={() => { if (!unavail) handleSelectDate(d) }}
                      disabled={unavail}
                      aria-pressed={isSel}
                      className={`flex-none flex flex-col items-center justify-center px-3 py-2 rounded-control border transition-colors duration-150 min-w-[56px] min-h-[64px] active:scale-[0.96] ${S_FOCUS} ${
                        unavail
                          ? 'border-transparent bg-surface-muted text-ink-muted cursor-not-allowed [&>span:nth-child(2)]:line-through'
                          : isSel
                            ? 'border-salon-accent bg-salon-accent text-salon-on-accent'
                            : 'border-border bg-surface text-ink hover:border-border-control'
                      }`}>
                      <span className={`text-[11px] font-medium uppercase tracking-[0.04em] ${isSel ? 'text-salon-on-accent' : 'text-ink-muted'}`}>
                        {d.toLocaleDateString(t.locale, {weekday:'short'})}
                      </span>
                      <span className="font-semibold text-base leading-5 mt-0.5">{d.getDate()}</span>
                      {isToday && <span className={`text-[10px] leading-3 font-semibold mt-0.5 ${isSel ? 'text-salon-on-accent' : 'text-salon-accent-ink'}`}>{t.today}</span>}
                    </button>
                  )
                })}
              </div>

              {/* Slot area */}
              {!selectedDate ? (
                <div className={`${S_CARD} p-6 text-center`}>
                  <p className="text-sm text-ink-muted">{t.selectDate}</p>
                </div>
              ) : slotsLoading ? (
                <div className={`${S_CARD} p-8 text-center`}>
                  <Spinner className="w-6 h-6 mx-auto" />
                  <p className="text-sm text-ink-muted mt-3">{t.loadingAvail}</p>
                </div>
              ) : allSlots.length === 0 ? (
                <div className={`${S_CARD} p-6 text-center space-y-1`}>
                  <p className="font-semibold text-ink text-sm">{t.noOpenings}</p>
                  <p className="text-sm text-ink-muted">{t.tryDifferent}</p>
                </div>
              ) : (
                <>
                  <p className="text-sm text-ink-muted mb-3">
                    {freeCount > 0 ? t.openings(freeCount) : t.allTaken}
                  </p>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {allSlots.map(({ time, available }) =>
                      !available ? (
                        <div
                          key={time}
                          aria-disabled="true"
                          className="slot-booked flex flex-col items-center justify-center gap-0.5 py-2 rounded-slot text-sm font-medium border min-h-[52px] select-none">
                          <span>{toAmPm(time)}</span>
                          <span className="text-[10px] font-normal leading-none tracking-[0.02em]">{t.unavailable}</span>
                        </div>
                      ) : (
                        <button
                          key={time}
                          onClick={() => setSelectedTime(time)}
                          aria-pressed={selectedTime === time}
                          className={`flex flex-col items-center justify-center gap-0.5 py-2 rounded-slot text-sm font-medium border transition-colors duration-150 min-h-[52px] active:scale-[0.96] ${S_FOCUS} ${
                            selectedTime === time
                              ? 'border-salon-accent bg-salon-accent text-salon-on-accent font-semibold'
                              : 'border-border bg-surface text-ink hover:border-salon-accent-ink hover:text-salon-accent-ink'
                          }`}>
                          <span>{toAmPm(time)}</span>
                        </button>
                      )
                    )}
                  </div>
                </>
              )}

              <div className="mt-6 flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between">
                <button
                  onClick={() => setStep(staff.length === 1 ? 'service' : 'staff')}
                  className={S_BACK}>
                  {t.back}
                </button>
                {selectedDate && selectedTime && !slotsLoading && (
                  <button
                    onClick={() => setStep('confirm')}
                    className={`${S_BTN_PRIMARY} h-12 w-full px-7 text-[15px] sm:w-auto`}>
                    {t.continue}
                  </button>
                )}
              </div>
            </section>
          )}

          {/* ── Step: Confirm ── */}
          {step === 'confirm' && (
            <section>
              <div className="mb-5">
                <h2 className={S_H2}>{t.confirmBooking}</h2>
                <p className={S_SUB}>{t.confirmSubtitle}</p>
              </div>

              {/* Booking summary card */}
              <div className={`${S_CARD} p-5 mb-5`}>
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between items-center">
                    <span className="text-ink-muted">{t.specialist}</span>
                    <span className="font-semibold text-ink">{selectedStaff?.name}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-ink-muted">{t.service}</span>
                    <span className="font-semibold text-ink">{selectedService?.name}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-ink-muted">{t.price}</span>
                    <span className="font-semibold text-ink">${((selectedService?.price_cents ?? 0)/100).toFixed(0)}</span>
                  </div>
                  <div className="h-px bg-border"/>
                  <div className="flex justify-between items-center">
                    <span className="text-ink-muted">{t.date}</span>
                    <span className="font-semibold text-ink">
                      {selectedDate?.toLocaleDateString(t.locale, {weekday:'short',day:'numeric',month:'long'})}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-ink-muted">{t.time}</span>
                    <span className="font-semibold text-salon-accent-ink text-base">{toAmPm(selectedTime ?? '')}</span>
                  </div>
                </div>
              </div>

              {/* Contact fields */}
              <div className="space-y-4 mb-5">
                <div>
                  <label htmlFor="client-name" className={S_LABEL}>
                    {t.yourName} <span className="text-danger font-normal" aria-hidden="true">*</span>
                  </label>
                  <input
                    id="client-name"
                    type="text"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    autoComplete="name"
                    placeholder={t.namePlaceholder}
                    className={S_INPUT}
                  />
                </div>
                <div>
                  <label htmlFor="client-phone" className={S_LABEL}>
                    {t.phone} <span className="text-danger font-normal" aria-hidden="true">*</span>
                  </label>
                  <div className={`flex rounded-control border bg-surface overflow-hidden transition-colors ${
                    phoneError ? 'border-danger' : 'border-border-control focus-within:border-salon-accent-ink'
                  }`}>
                    <select
                      value={countryCode}
                      onChange={e => setCountryCode(e.target.value)}
                      className="bg-surface-muted border-r border-border px-2.5 text-[15px] text-ink cursor-pointer min-h-[52px] flex-none focus-visible:-outline-offset-2"
                      aria-label="Country code"
                    >
                      {COUNTRIES.map(c => (
                        <option key={c.code} value={c.code}>{c.flag} {c.dial}</option>
                      ))}
                    </select>
                    <input
                      id="client-phone"
                      type="tel"
                      value={phoneLocal}
                      onChange={e => { setPhoneLocal(e.target.value); if (phoneError) setPhoneError('') }}
                      autoComplete="tel-national"
                      placeholder="555 000 0000"
                      aria-invalid={phoneError ? true : undefined}
                      className="flex-1 min-w-0 px-4 text-[15px] text-ink bg-transparent placeholder:text-ink-muted min-h-[52px] focus-visible:-outline-offset-2"
                    />
                  </div>
                  {phoneError && <p className="text-danger text-sm mt-1.5">{phoneError}</p>}
                </div>
                <div>
                  <label htmlFor="client-email" className={S_LABEL}>
                    {t.email} <span className="text-ink-muted font-normal text-sm">{t.emailOptional}</span>
                  </label>
                  <input
                    id="client-email"
                    type="email"
                    value={clientEmail}
                    onChange={e => setClientEmail(e.target.value)}
                    autoComplete="email"
                    placeholder={t.emailPlaceholder}
                    className={S_INPUT}
                  />
                </div>

                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={smsConsent}
                    onChange={e => setSmsConsent(e.target.checked)}
                    className="mt-0.5 w-5 h-5 rounded-check border-border-control accent-salon-accent flex-none cursor-pointer"
                  />
                  <span className="text-sm text-ink-secondary leading-relaxed">{t.smsConsent}</span>
                </label>

                <div className="flex items-center gap-2 text-sm text-ink-secondary bg-surface-muted rounded-control px-3 py-2.5">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="flex-none text-ink-muted" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg>
                  <span>{t.emailNotice}</span>
                </div>
              </div>

              <div role="alert" aria-live="assertive">
                {error && (
                  <div className="text-danger text-sm mb-4 bg-danger-soft border border-danger/30 px-4 py-3 rounded-card">
                    {error}
                  </div>
                )}
              </div>

              <div className="space-y-4 sm:space-y-2.5">
                <button
                  onClick={handleConfirm}
                  disabled={submitting}
                  className={`${S_BTN_PRIMARY} w-full h-[52px] text-[15px]`}>
                  {submitting
                    ? <span className="flex items-center justify-center gap-2"><Spinner className="w-4 h-4" />{t.bookingProgress}</span>
                    : t.confirmBtn}
                </button>
                <button
                  onClick={() => setStep('time')}
                  className={`${S_BACK.replace('sm:w-auto ', '')}`}>
                  {t.back}
                </button>
              </div>
            </section>
          )}
        </div>
      )}

      <SalonFooter org={org} />
      <SalonFooterBar org={org} />
    </main>
  )
}
