import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { planAwaitingPayment } from './billing'
import { today } from './format'

/**
 * Marks onboarding finished when the client is at the payment step and has
 * nothing to pay up front (a per-session plan, or a plan that is already
 * active). Server only: the caller passes the client id it got from the
 * signed-in session, never one from a form.
 */
export async function finishIfNothingDue(clientId: string) {
  const admin = createAdminClient()
  if (await planAwaitingPayment(admin, clientId)) return false
  const now = new Date().toISOString()
  const { data } = await admin.from('onboarding').update({ step: 'done', completed_at: now }).eq('client_id', clientId).eq('step', 'payment').select('client_id')
  if (!data?.length) return false
  await admin.from('clients').update({ status: 'active' }).eq('id', clientId).in('status', ['lead', 'onboarding'])
  await admin.from('clients').update({ start_date: today() }).eq('id', clientId).is('start_date', null)
  return true
}

export const STEPS = [
  { key: 'welcome', label: 'Welcome' },
  { key: 'intake', label: 'About you' },
  { key: 'contract', label: 'Agreement' },
  { key: 'payment', label: 'Payment' },
] as const
