'use server'

import { revalidatePath } from 'next/cache'
import { requireStaff } from '@/lib/portal/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { cancelPlanSubscription, changeSubscriptionPrice, resetPendingPlan, voidPendingPayment } from '@/lib/portal/billing'
import { emails, sendPortalEmail } from '@/lib/portal/email'
import { later } from '@/lib/portal/later'
import { UUID, centsOrNull, fail, intOrNull, str } from '@/lib/portal/form'
import { money } from '@/lib/portal/format'
import { BillingError } from '@/lib/stripe/server'
import type { FormState } from '@/components/portal/forms'

/**
 * Billing actions for admins. Each one first reads the plan or payment with
 * the admin's own database client: row level security returns it only if the
 * client is theirs. Only then is the service client or Stripe used.
 */
const refresh = () => revalidatePath('/portal/admin', 'layout')

function problem(error: unknown): FormState {
  if (error instanceof BillingError) return { error: error.message }
  console.error('[billing] action failed', error instanceof Error ? error.message : '')
  return { error: 'Stripe could not complete that. Nothing was changed. Try again.' }
}

async function myPlan(planId: string) {
  const viewer = await requireStaff()
  if (!UUID.test(planId)) return { viewer, plan: null }
  const { data: plan } = await viewer.supabase.from('plans').select('*').eq('id', planId).maybeSingle()
  return { viewer, plan }
}

/** Asks a client to pay for sessions, or for another session pack. */
export async function requestPayment(_: FormState, data: FormData): Promise<FormState> {
  const { viewer, plan } = await myPlan(str(data, 'plan_id'))
  if (!plan || !['draft', 'pending', 'active'].includes(plan.status)) return { error: 'Plan not found.' }
  if (plan.type === 'monthly_subscription') return { error: 'A subscription is charged automatically.' }
  // The price comes from the plan. The form only says how many.
  if (!plan.amount_cents) return { error: 'Set the amount on the plan first.' }
  const count = plan.type === 'per_session' ? intOrNull(data, 'sessions') ?? 1 : 1
  if (Number.isNaN(count) || count < 1 || count > 50) return { error: 'Enter a number of sessions from 1 to 50.' }

  const { data: client } = await viewer.supabase.from('clients').select('id, full_name, email, coach_id').eq('id', plan.client_id).maybeSingle()
  if (!client) return { error: 'Client not found.' }

  const amount = plan.amount_cents * count
  const description = plan.type === 'session_pack' ? `Session pack, ${plan.sessions_included ?? 0} sessions` : count === 1 ? 'One session' : `${count} sessions`
  const admin = createAdminClient()
  const { error } = await admin.from('payments').insert({ client_id: client.id, coach_id: client.coach_id, plan_id: plan.id, kind: 'one_time', description, amount_cents: amount, currency: plan.currency, status: 'pending' })
  if (error) return fail(error)

  const { email, full_name } = client
  if (email) later(() => sendPortalEmail(email, ...emails.paymentRequested(full_name.split(/\s+/)[0])))
  refresh()
  return { ok: `Requested ${money(amount, plan.currency)}. The client pays it from their Billing page.` }
}

export async function withdrawPayment(data: FormData) {
  const viewer = await requireStaff()
  const id = str(data, 'payment_id')
  if (!UUID.test(id)) return
  const { data: payment } = await viewer.supabase.from('payments').select('id').eq('id', id).eq('status', 'pending').maybeSingle()
  if (!payment) return
  try {
    await voidPendingPayment(payment.id)
  } catch (error) {
    problem(error)
  }
  refresh()
}

export async function cancelSubscription(_: FormState, data: FormData): Promise<FormState> {
  const { plan } = await myPlan(str(data, 'plan_id'))
  if (!plan) return { error: 'Plan not found.' }
  const when = str(data, 'when')
  if (when !== 'period_end' && when !== 'now' && when !== 'undo') return { error: 'Choose when it should end.' }
  try {
    await cancelPlanSubscription(plan.id, when)
  } catch (error) {
    return problem(error)
  }
  refresh()
  return { ok: when === 'undo' ? 'The subscription will keep renewing.' : when === 'now' ? 'The subscription has ended.' : 'The subscription will end when the paid period does.' }
}

export async function changePrice(_: FormState, data: FormData): Promise<FormState> {
  const { plan } = await myPlan(str(data, 'plan_id'))
  if (!plan) return { error: 'Plan not found.' }
  const amount = centsOrNull(data, 'amount')
  if (amount === null || Number.isNaN(amount)) return { error: 'Enter the new amount in dollars, for example 315 or 315.50.' }
  try {
    await changeSubscriptionPrice(plan.id, amount)
  } catch (error) {
    return problem(error)
  }
  refresh()
  return { ok: `Saved. ${money(amount, plan.currency)} from the next renewal.` }
}

/** A plan waiting for its first payment goes back to a draft so it can be edited. */
export async function reopenPlan(_: FormState, data: FormData): Promise<FormState> {
  const { plan } = await myPlan(str(data, 'plan_id'))
  if (!plan) return { error: 'Plan not found.' }
  try {
    await resetPendingPlan(plan.id)
  } catch (error) {
    return problem(error)
  }
  refresh()
  return { ok: 'The plan is a draft again.' }
}

/** Ends a plan that has no subscription behind it, so a new one can be set. */
export async function endPlan(_: FormState, data: FormData): Promise<FormState> {
  const { plan } = await myPlan(str(data, 'plan_id'))
  if (!plan) return { error: 'Plan not found.' }
  if (plan.stripe_subscription_id && ['active', 'past_due'].includes(plan.status)) return { error: 'End the subscription first.' }
  if (!['draft', 'active'].includes(plan.status)) return { error: 'This plan cannot be ended from here.' }
  const admin = createAdminClient()
  const { data: waiting } = await admin.from('payments').select('id').eq('plan_id', plan.id).eq('status', 'pending').limit(1)
  if (waiting?.length) return { error: 'Withdraw the payment that is waiting first.' }
  const { error } = await admin.from('plans').update({ status: 'ended' }).eq('id', plan.id)
  if (error) return fail(error)
  refresh()
  return { ok: 'Plan ended.' }
}

export async function setSessionsRemaining(_: FormState, data: FormData): Promise<FormState> {
  const { viewer, plan } = await myPlan(str(data, 'plan_id'))
  if (!plan || plan.type !== 'session_pack') return { error: 'Plan not found.' }
  const left = intOrNull(data, 'sessions_remaining')
  if (left === null || Number.isNaN(left) || left < 0 || left > 999) return { error: 'Enter a whole number.' }
  const { error } = await viewer.supabase.from('plans').update({ sessions_remaining: left }).eq('id', plan.id)
  if (error) return fail(error)
  refresh()
  return { ok: 'Saved.' }
}
