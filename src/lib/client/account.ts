// Spec 006 · account deletion (Apple 5.1.1(v), Google Play). Removes everything Noble keeps for the account:
// saved looks (files + rows), devices, favorites, the account row and the auth user. Bookings stay with the
// salons (their records); client_account_id on them becomes NULL by the foreign key.
import { supabaseAdmin as db } from '@/lib/supabase-server'
import { logger } from '@/lib/logger'

export const CLIENT_LOOKS_BUCKET = 'client-looks'

export async function deleteClientAccount(id: string): Promise<boolean> {
  const { data: files } = await db.storage.from(CLIENT_LOOKS_BUCKET).list(id, { limit: 1000 })
  if (files?.length) await db.storage.from(CLIENT_LOOKS_BUCKET).remove(files.map((f: { name: string }) => `${id}/${f.name}`))
  const del = await db.from('client_accounts').delete().eq('id', id) // devices, favorites, looks: ON DELETE CASCADE
  if (del.error) { logger.error({ event: 'client_account_delete_failed', code: del.error.code }); return false }
  const { error } = await db.auth.admin.deleteUser(id)
  if (error) { logger.error({ event: 'client_auth_delete_failed', msg: error.message }); return false }
  logger.info({ event: 'client_account_deleted' })
  return true
}
