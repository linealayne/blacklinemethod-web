import 'server-only'
import type Stripe from 'stripe'
import type { createAdminClient } from '@/lib/supabase/admin'
import { today } from '@/lib/portal/format'
import { getStripe, stripeConfigured } from './server'

/**
 * What happens after Stripe says something happened. Every function here is
 * safe to run twice with the same input: the webhook can be delivered more
 * than once, out of order, and the return page runs the same code.
 *
 * Nothing here trusts an amount or an id from the browser. Rows are found
 * by ids this server wrote into Stripe's metadata when it created the
 * Checkout Session, and are checked against the client they belong to.
 */
type Admin = ReturnType<typeof createAdminClient>

const iso = (seconds: number | null | undefined) => (seconds ? new Date(seconds * 1000).toISOString() : null)
const idOf = (value: string | { id: string } | null | undefined) => (typeof value === 'string' ? value : value?.id ?? null)
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Stripe's subscription status as the portal's plan status. */
function planStatus(status: string) {
  if (status === 'active' || status === 'trialing' || status === 'paused') return 'active'
  if (status === 'past_due' || status === 'unpaid') return 'past_due'
  if (status === 'canceled' || status === 'incomplete_expired') return 'canceled'
  return 'pending' // incomplete: the first payment has not gone through yet
}

/** The onboarding payment step is finished: the client is fully set up. */
async function finishOnboardingPayment(admin: Admin, clientId: string) {
  const now = new Date().toISOString()
  const { data } = await admin.from('onboarding').update({ step: 'done', payment_completed_at: now, completed_at: now }).eq('client_id', clientId).eq('step', 'payment').select('client_id')
  if (data?.length) {
    await admin.from('clients').update({ status: 'active' }).eq('id', clientId).in('status', ['lead', 'onboarding'])
    await admin.from('clients').update({ start_date: today() }).eq('id', clientId).is('start_date', null)
  }
}

async function findPlan(admin: Admin, subscriptionId: string | null, planId: string | null | undefined) {
  if (subscriptionId) {
    const { data } = await admin.from('plans').select('*').eq('stripe_subscription_id', subscriptionId).maybeSingle()
    if (data) return data
  }
  if (planId && UUID.test(planId)) {
    const { data } = await admin.from('plans').select('*').eq('id', planId).maybeSingle()
    // Only a plan with no subscription yet, or this same one, may be claimed.
    if (data && (!data.stripe_subscription_id || data.stripe_subscription_id === subscriptionId)) return data
  }
  return null
}

/** Copies a subscription's state onto its plan. */
export async function applySubscription(admin: Admin, subscription: Stripe.Subscription) {
  const plan = await findPlan(admin, subscription.id, subscription.metadata?.plan_id)
  if (!plan) return
  const item = subscription.items?.data?.[0]
  const status = planStatus(subscription.status)

  // The first payment never went through and Stripe gave up on it: the plan
  // goes back to a draft so the client can start again from their portal.
  if (subscription.status === 'incomplete_expired' && (plan.status === 'draft' || plan.status === 'pending')) {
    await admin.from('payments').delete().eq('plan_id', plan.id).eq('kind', 'subscription').eq('status', 'pending')
    await admin.from('plans').update({ status: 'draft', stripe_subscription_id: null, stripe_checkout_session_id: null }).eq('id', plan.id)
    return
  }
  // A plan that has ended stays ended, whatever arrives late.
  if (plan.status === 'canceled' || plan.status === 'ended') {
    if (status !== 'canceled') return
  }
  await admin
    .from('plans')
    .update({
      status,
      stripe_subscription_id: subscription.id,
      current_period_end: iso(subscription.status === 'trialing' ? subscription.trial_end : item?.current_period_end) ?? plan.current_period_end,
      cancel_at_period_end: Boolean(subscription.cancel_at_period_end || subscription.cancel_at),
    })
    .eq('id', plan.id)
  if (status === 'active') await finishOnboardingPayment(admin, plan.client_id)
}

/** The current truth about a subscription, straight from Stripe when possible. */
async function freshSubscription(subscription: Stripe.Subscription) {
  if (!stripeConfigured()) return subscription
  try {
    return await getStripe().subscriptions.retrieve(subscription.id)
  } catch {
    return subscription
  }
}

/** A Checkout Session finished. Flips the stored pending rows to paid and active. */
export async function fulfillCheckoutSession(admin: Admin, session: Stripe.Checkout.Session) {
  if (session.status !== 'complete') return
  const meta = session.metadata ?? {}
  const clientId = meta.client_id
  if (!clientId || !UUID.test(clientId)) return
  const settled = session.payment_status === 'paid' || session.payment_status === 'no_payment_required'

  if (session.mode === 'subscription') {
    const subscriptionId = idOf(session.subscription)
    const plan = await findPlan(admin, subscriptionId, meta.plan_id)
    if (!plan || plan.client_id !== clientId || !settled) return

    if (plan.status === 'draft' || plan.status === 'pending') {
      await admin.from('plans').update({ status: 'active', stripe_subscription_id: subscriptionId, stripe_checkout_session_id: session.id }).eq('id', plan.id)
    } else if (!plan.stripe_subscription_id && subscriptionId) {
      // The invoice event arrived first and already activated the plan.
      await admin.from('plans').update({ stripe_subscription_id: subscriptionId, stripe_checkout_session_id: session.id }).eq('id', plan.id)
    }

    // The pending row stored before Checkout opened (only when money was due today).
    const { data: pending } = await admin.from('payments').select('id').eq('stripe_checkout_session_id', session.id).eq('status', 'pending').maybeSingle()
    if (pending) {
      const invoiceId = idOf(session.invoice)
      const { data: recorded } = invoiceId ? await admin.from('payments').select('id').eq('stripe_invoice_id', invoiceId).neq('id', pending.id).maybeSingle() : { data: null }
      if (recorded || session.payment_status !== 'paid' || !session.amount_total) {
        // The invoice event got here first, or nothing was charged today.
        await admin.from('payments').delete().eq('id', pending.id).eq('status', 'pending')
      } else {
        await admin
          .from('payments')
          .update({ status: 'paid', amount_cents: session.amount_total, currency: session.currency ?? 'usd', stripe_invoice_id: invoiceId, paid_at: new Date().toISOString(), failure_reason: null })
          .eq('id', pending.id)
          .eq('status', 'pending')
      }
    }

    if (subscriptionId && stripeConfigured()) {
      try {
        await applySubscription(admin, await getStripe().subscriptions.retrieve(subscriptionId))
      } catch {
        // The subscription events carry the same facts and will fill this in.
      }
    }
    await finishOnboardingPayment(admin, clientId)
    return
  }

  if (session.mode === 'payment') {
    const paymentId = meta.payment_id
    if (!paymentId || !UUID.test(paymentId) || session.payment_status !== 'paid') return
    const intentId = idOf(session.payment_intent)

    let receipt: string | null = null
    let chargeId: string | null = null
    if (intentId && stripeConfigured()) {
      try {
        const intent = await getStripe().paymentIntents.retrieve(intentId, { expand: ['latest_charge'] })
        const charge = intent.latest_charge
        if (charge && typeof charge !== 'string') {
          receipt = charge.receipt_url ?? null
          chargeId = charge.id
        }
      } catch {
        // A receipt link is a convenience. The payment is recorded without it.
      }
    }

    // Exactly once: only a row that is still pending is flipped, and only
    // then is the session pack credited.
    const { data: flipped } = await admin
      .from('payments')
      .update({
        status: 'paid',
        amount_cents: session.amount_total ?? undefined,
        currency: session.currency ?? 'usd',
        stripe_checkout_session_id: session.id,
        stripe_payment_intent_id: intentId,
        stripe_charge_id: chargeId,
        receipt_url: receipt,
        paid_at: new Date().toISOString(),
        failure_reason: null,
      })
      .eq('id', paymentId)
      .eq('client_id', clientId)
      .eq('status', 'pending')
      .select('id, plan_id')
    const paid = flipped?.[0]
    if (!paid) return

    if (paid.plan_id) {
      const { data: plan } = await admin.from('plans').select('id, type, status, sessions_included, sessions_remaining').eq('id', paid.plan_id).maybeSingle()
      if (plan && plan.status !== 'canceled' && plan.status !== 'ended') {
        // A paid pack adds its sessions to whatever is left.
        const credit = plan.type === 'session_pack' ? { sessions_remaining: (plan.sessions_remaining ?? 0) + (plan.sessions_included ?? 0) } : {}
        await admin.from('plans').update({ status: 'active', ...credit }).eq('id', plan.id)
      }
    }
    await finishOnboardingPayment(admin, clientId)
  }
}

const FAILED = 'The card could not be charged.'

/** An invoice was paid, or a charge on it failed. One payments row per invoice. */
async function recordInvoice(admin: Admin, invoice: Stripe.Invoice, outcome: 'paid' | 'failed') {
  if (!invoice.id) return
  const details = invoice.parent?.subscription_details ?? null
  const subscriptionId = idOf(details?.subscription)
  const plan = await findPlan(admin, subscriptionId, details?.metadata?.plan_id)
  const customerId = idOf(invoice.customer)

  let clientId = plan?.client_id ?? null
  if (!clientId && customerId) {
    const { data } = await admin.from('clients').select('id').eq('stripe_customer_id', customerId).maybeSingle()
    clientId = data?.id ?? null
  }
  if (!clientId) return // not one of the portal's customers

  const first = invoice.billing_reason === 'subscription_create'
  // A declined card while the client is still in Checkout is not a failed
  // renewal: they are looking at the error and can try another card.
  if (outcome === 'failed' && first && (!plan || plan.status === 'draft' || plan.status === 'pending')) return
  // Nothing was charged (a start with the first charge set for later).
  if (outcome === 'paid' && !invoice.amount_paid && !invoice.amount_due) return

  const { data: client } = await admin.from('clients').select('coach_id').eq('id', clientId).maybeSingle()
  const period = invoice.lines?.data?.[0]?.period
  const retry = invoice.next_payment_attempt
  const row = {
    client_id: clientId,
    plan_id: plan?.id ?? null,
    kind: subscriptionId ? 'subscription' : 'one_time',
    description: subscriptionId ? 'Blackline Coaching, subscription' : invoice.description ?? 'Blackline Coaching',
    amount_cents: outcome === 'paid' ? invoice.amount_paid : invoice.amount_due,
    currency: invoice.currency,
    status: outcome,
    failure_reason: outcome === 'failed' ? (retry ? `${FAILED} Another attempt is scheduled.` : FAILED) : null,
    stripe_invoice_id: invoice.id,
    hosted_invoice_url: invoice.hosted_invoice_url ?? null,
    period_start: iso(period?.start),
    period_end: iso(period?.end),
    paid_at: outcome === 'paid' ? iso(invoice.status_transitions?.paid_at) ?? new Date().toISOString() : null,
  }

  const { data: existing } = await admin.from('payments').select('id, status').eq('stripe_invoice_id', invoice.id).maybeSingle()
  if (existing) {
    // A late "failed" never overwrites a payment that has since gone through.
    if (!(outcome === 'failed' && existing.status === 'paid')) await admin.from('payments').update(row).eq('id', existing.id)
  } else {
    // The first invoice of a subscription belongs to the row stored before Checkout.
    const { data: stored } = first && plan ? await admin.from('payments').select('id').eq('plan_id', plan.id).eq('kind', 'subscription').eq('status', 'pending').is('stripe_invoice_id', null).limit(1).maybeSingle() : { data: null }
    if (stored) {
      await admin.from('payments').update(row).eq('id', stored.id)
    } else {
      // The coach is the client's coach on the day of the charge.
      const { error } = await admin.from('payments').insert({ ...row, coach_id: client?.coach_id ?? null })
      if (error && error.code === '23505') await admin.from('payments').update(row).eq('stripe_invoice_id', invoice.id)
      else if (error) throw new Error(`payments insert failed (${error.code})`)
    }
  }

  if (plan && plan.status !== 'canceled' && plan.status !== 'ended') {
    // Whichever event arrives first links the plan to its subscription.
    const link = !plan.stripe_subscription_id && subscriptionId ? { stripe_subscription_id: subscriptionId } : {}
    if (outcome === 'paid') {
      await admin.from('plans').update({ status: 'active', ...link, ...(period?.end ? { current_period_end: iso(period.end) } : {}) }).eq('id', plan.id)
      await finishOnboardingPayment(admin, clientId)
    } else {
      await admin.from('plans').update({ status: 'past_due' }).eq('id', plan.id)
    }
  }
}

/** The events the webhook endpoint listens for. */
export const HANDLED_EVENTS = [
  'checkout.session.completed',
  'invoice.paid',
  'invoice.payment_failed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
] as const

export async function handleStripeEvent(admin: Admin, event: Stripe.Event) {
  switch (event.type) {
    case 'checkout.session.completed':
      return fulfillCheckoutSession(admin, event.data.object as Stripe.Checkout.Session)
    case 'invoice.paid':
      return recordInvoice(admin, event.data.object as Stripe.Invoice, 'paid')
    case 'invoice.payment_failed':
      return recordInvoice(admin, event.data.object as Stripe.Invoice, 'failed')
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
      // Events can arrive out of order, so the current state is read back.
      return applySubscription(admin, await freshSubscription(event.data.object as Stripe.Subscription))
    case 'customer.subscription.deleted': {
      const subscription = event.data.object as Stripe.Subscription
      return applySubscription(admin, { ...subscription, status: 'canceled' })
    }
    default:
      return
  }
}
