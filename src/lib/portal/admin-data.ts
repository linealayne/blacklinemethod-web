import 'server-only'
import { cache } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'
import { UUID } from './form'

type DB = SupabaseClient<Database>

export interface Coach {
  id: string
  display_name: string
}

/**
 * The admins the viewer can see. Row level security returns every admin to
 * the owner and only themselves to a coach, so a coach's list has one entry
 * and no filter is ever drawn for them.
 */
export const coachList = cache(async (supabase: DB): Promise<Coach[]> => {
  const { data } = await supabase.from('profiles').select('id, display_name, role').in('role', ['owner', 'coach']).order('role', { ascending: false }).order('display_name')
  return (data ?? []).map(({ id, display_name }) => ({ id, display_name }))
})

/** The owner's coach filter: a coach id from the query string, or null for all. */
export function pickCoach(isOwner: boolean, coaches: Coach[], raw: string | undefined) {
  if (!isOwner || !raw || !UUID.test(raw)) return null
  return coaches.find((c) => c.id === raw)?.id ?? null
}

/** A monthly subscription's amount as a monthly figure. */
export function monthlyCents(plan: { amount_cents: number | null; billing_interval: string | null }) {
  const amount = plan.amount_cents ?? 0
  if (plan.billing_interval === 'week') return Math.round((amount * 52) / 12)
  if (plan.billing_interval === 'year') return Math.round(amount / 12)
  return amount
}
