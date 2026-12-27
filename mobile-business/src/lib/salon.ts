// The signed-in owner's salon, read through Supabase with the owner's session (the same RLS rules as the web
// dashboard). Only the fields the app shows.
import { supabase } from '@core/supabase'

export interface OwnSalon { id: string; name: string; slug: string; timezone: string | null; sub_status: string | null; trial_ends_at: string | null }

export async function loadOwnSalon(userId: string): Promise<OwnSalon | null> {
  const { data, error } = await supabase.from('organizations')
    .select('id, name, slug, timezone, sub_status, trial_ends_at').eq('owner_id', userId).maybeSingle()
  if (error) throw new Error('Could not load your salon. Please try again.')
  return data as OwnSalon | null
}
