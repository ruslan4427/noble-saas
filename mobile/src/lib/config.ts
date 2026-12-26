import Constants from 'expo-constants'

// Public values only (the same the website ships). Never put a service key in the app.
export const API_BASE: string =
  process.env.EXPO_PUBLIC_API_BASE ?? (Constants.expoConfig?.extra as { apiBase?: string } | undefined)?.apiBase ?? 'https://www.noblelink.app'
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? ''
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? ''
export const PRIVACY_URL = `${API_BASE}/legal/privacy`
export const TERMS_URL = `${API_BASE}/legal/terms`
