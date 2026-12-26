// Supabase Auth only (phone OTP + session). Data comes from /api/client/*, never straight from the database.
// The session lives in the Keychain / Keystore (expo-secure-store). SecureStore values are limited in size,
// so long values are split into chunks.
import * as SecureStore from 'expo-secure-store'
import { createClient } from '@supabase/supabase-js'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config'

const CHUNK = 1800
const chunked = {
  async getItem(key: string) {
    const n = Number(await SecureStore.getItemAsync(`${key}.n`))
    if (!n) return SecureStore.getItemAsync(key)
    const parts = await Promise.all(Array.from({ length: n }, (_, i) => SecureStore.getItemAsync(`${key}.${i}`)))
    return parts.every((p) => p !== null) ? parts.join('') : null
  },
  async setItem(key: string, value: string) {
    await chunked.removeItem(key)
    if (value.length <= CHUNK) return SecureStore.setItemAsync(key, value)
    const parts = value.match(new RegExp(`[\\s\\S]{1,${CHUNK}}`, 'g')) ?? []
    await Promise.all(parts.map((p, i) => SecureStore.setItemAsync(`${key}.${i}`, p)))
    await SecureStore.setItemAsync(`${key}.n`, String(parts.length))
  },
  async removeItem(key: string) {
    const n = Number(await SecureStore.getItemAsync(`${key}.n`))
    await Promise.all([SecureStore.deleteItemAsync(key), SecureStore.deleteItemAsync(`${key}.n`),
      ...Array.from({ length: n || 0 }, (_, i) => SecureStore.deleteItemAsync(`${key}.${i}`))])
  },
}

export const supabaseConfigured = !!SUPABASE_URL && !!SUPABASE_ANON_KEY

export const supabase = createClient(SUPABASE_URL || 'https://not-configured.invalid', SUPABASE_ANON_KEY || 'not-configured', {
  auth: { storage: chunked, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
})

/** "(303) 555-0123" or "3035550123" → "+13035550123"; null when it is not a US/Canada number. */
export function toE164US(input: string): string | null {
  const d = input.replace(/\D/g, '')
  const ten = d.length === 11 && d.startsWith('1') ? d.slice(1) : d
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(ten) ? `+1${ten}` : null
}
