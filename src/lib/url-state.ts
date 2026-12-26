'use client'
// State in the URL (2026-12-26): reload or a copied link opens the same tab, view and date.
// Read once after mount (SSR renders the default), written with history.replaceState so the
// back button is not filled with every click; Next's router stays in sync with replaceState.
// Never put personal data (name, phone, email) here.
import { useCallback, useEffect, useState } from 'react'

/** New search string with `updates` applied; null or the default value removes the key. */
export function withParams(search: string, updates: Record<string, string | null | undefined>): string {
  const p = new URLSearchParams(search)
  for (const [k, v] of Object.entries(updates)) {
    if (v === null || v === undefined || v === '') p.delete(k)
    else p.set(k, v)
  }
  const s = p.toString()
  return s ? `?${s}` : ''
}

export function readParam(key: string): string | null {
  if (typeof window === 'undefined') return null
  return new URLSearchParams(window.location.search).get(key)
}

export function writeParams(updates: Record<string, string | null | undefined>): void {
  if (typeof window === 'undefined') return
  const next = withParams(window.location.search, updates)
  if (next === window.location.search || (next === '' && window.location.search === '')) return
  window.history.replaceState(window.history.state, '', `${window.location.pathname}${next}${window.location.hash}`)
}

/** A string state mirrored in ?key=. Only values in `allowed` are read back; the default is not written. */
export function useQueryState<T extends string>(key: string, def: T, allowed: readonly T[]): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(def)
  useEffect(() => {
    const q = readParam(key)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (q && (allowed as readonly string[]).includes(q)) setValue(q as T)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  const set = useCallback((v: T) => { setValue(v); writeParams({ [key]: v === def ? null : v }) }, [key, def])
  return [value, set]
}

export const isYmd = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T12:00:00Z'))
export const isHm = (s: string | null): s is string => !!s && /^([01]\d|2[0-3]):[0-5]\d$/.test(s)
export const isId = (s: string | null): s is string => !!s && /^[A-Za-z0-9-]{1,64}$/.test(s)
