// JSON calls to the Noble web API with the signed-in user's Bearer token. Both apps use it.
import { API_BASE } from './config'
import { supabase } from './supabase'

export class ApiError<C extends string = string> extends Error {
  constructor(public status: number, public code: C | 'NETWORK', message: string) { super(message) }
}

export async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: { Accept: 'application/json', ...(typeof init.body === 'string' ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers },
    })
  } catch {
    throw new ApiError(0, 'NETWORK', 'No connection. Please try again.')
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, String(body.code ?? 'SERVER_ERROR'), body.error || 'Something went wrong. Please try again.')
  return body as T
}
