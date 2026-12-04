import 'server-only'
import type Stripe from 'stripe'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Database } from '@/lib/supabase/database.types'
import { fulfillCheckoutSession } from '@/lib/stripe/fulfill'
import { BillingError, getStripe } from '@/lib/stripe/server'
import { zonedMidnight } from './format'
import { siteUrl } from './site'

/**
 * Billing, server side. The rules this file keeps:
 *
 *  - Server-authoritative pricing. Every amount sent to Stripe is read here
 *    from the plans table (or from a payments row an admin created from it).
 *    Nothing the browser sends is ever used as a price.
 *  - Store first. A pending row exists in the database before Checkout
 *    opens; only Stripe's signed webhook (or the same check on the return
 *    page) flips it to paid or active.
 *  - Callers prove access first, with the signed-in person's own database
 *    client. These functions then use the service client.
 */
type Admin = ReturnType<typeof createAdminClient>
type Plan = Database['public']['Tables']['plans']['Row']
type Payment = Database['public']['Tables']['payments']['Row']
type ClientRow = Pick<Database['public']['Tables']['clients']['Row'], 'id' | 'full_name' | 'email' | 'coach_id' | 'stripe_customer_id'>

/** One product for everything the practice sells; each client gets their own price on it. */
export const PRODUCT_ID = 'blackline_coaching'
export const PRODUCT_NAME = 'Blackline Coaching'
/** Stripe's smallest card charge in USD. */
const MIN_CENTS = 50

export type ReturnTo = 'onboarding' | 'billing'
const returnUrls = (to: ReturnTo) => {
  const base = `${siteUrl()}/portal/${to === 'onboarding' ? 'onboarding' : 'billing'}`
  return { success_url: `${base}?paid=1`, cancel_url: `${base}?paid=0` }
}

const missing = (error: unknown) => (error as { code?: string } | null)?.code === 'resource_missing'

async function ensureProduct(stripe: Stripe) {
  try {
    const product = await stripe.products.retrieve(PRODUCT_ID)
    if (!product.active) await stripe.products.update(PRODUCT_ID, { active: true })
    return PRODUCT_ID
  } catch (error) {
    if (!missing(error)) throw error
  }
  try {
    await stripe.products.create({ id: PRODUCT_ID, name: PRODUCT_NAME })
  } catch (error) {
    // Two requests can race to create it; the loser finds it already there.
    if ((error as { code?: string }).code !== 'resource_already_exists') throw error
  }
  return PRODUCT_ID
}

async function loadClient(admin: Admin, clientId: string): Promise<ClientRow> {
  const { data } = await admin.from('clients').select('id, full_name, email, coach_id, stripe_customer_id').eq('id', clientId).maybeSingle()
  if (!data) throw new BillingError('Client not found.')
  return data
}

async function ensureCustomer(admin: Admin, stripe: Stripe, client: ClientRow) {
  if (client.stripe_customer_id) {
    try {
      const existing = await stripe.customers.retrieve(client.stripe_customer_id)
      if (!existing.deleted) return existing.id
    } catch (error) {
      if (!missing(error)) throw error
    }
  }
  if (!client.email) throw new BillingError('The client needs an email address before billing can start.')
  const customer = await stripe.customers.create({ email: client.email, name: client.full_name, metadata: { client_id: client.id } })
  const { error } = await admin.from('clients').update({ stripe_customer_id: customer.id }).eq('id', client.id)
  if (error) throw new BillingError('Billing could not be set up. Try again.')
  return customer.id
}

/** The client's own price for their subscription, at the amount on their plan. */
async function ensurePrice(admin: Admin, stripe: Stripe, plan: Plan, client: ClientRow, product: string) {
  const amount = plan.amount_cents ?? 0
  const interval = (plan.billing_interval ?? 'month') as 'week' | 'month' | 'year'
  if (plan.stripe_price_id) {
    try {
      const price = await stripe.prices.retrieve(plan.stripe_price_id)
      if (price.active && price.unit_amount === amount && price.currency === plan.currency && price.recurring?.interval === interval) return price.id
    } catch (error) {
      if (!missing(error)) throw error
    }
  }
  const price = await stripe.prices.create({
    product,
    currency: plan.currency,
    unit_amount: amount,
    recurring: { interval },
    nickname: client.full_name,
    metadata: { client_id: client.id, plan_id: plan.id },
  })
  await admin.from('plans').update({ stripe_product_id: product, stripe_price_id: price.id }).eq('id', plan.id)
  return price.id
}

/**
 * When a subscription's first charge should land.
 *
 * Moving a client off Trainerize, the admin sets "first charge date" to the
 * client's next Trainerize renewal. The client adds their card now and pays
 * nothing until that day, so they are never charged twice for one period.
 *
 *  - No date, or a date that has arrived: charge today.
 *  - Up to 27 days out: `billing_cycle_anchor` with `proration_behavior:
 *    'none'`. Stripe's guidance for migrated subscriptions: no invoice at
 *    all until the anchor, then the full amount on that day of every cycle.
 *    (A Checkout anchor must fall inside the first billing period.)
 *  - Further out: `trial_end`, which moves the anchor to the same moment
 *    and has no one-period limit.
 *
 * The charge is set for noon Central on the chosen date.
 */
export function firstCharge(date: string | null, nowMs = Date.now()): { mode: 'now' } | { mode: 'anchor' | 'trial'; at: number } {
  if (!date) return { mode: 'now' }
  const atMs = new Date(zonedMidnight(date)).getTime() + 12 * 3600_000
  if (atMs <= nowMs + 3600_000) return { mode: 'now' }
  const days = (atMs - nowMs) / 86_400_000
  return { mode: days <= 27 ? 'anchor' : 'trial', at: Math.floor(atMs / 1000) }
}

/** Closes a Checkout Session that is still open, or settles one that finished. */
async function retireSession(admin: Admin, stripe: Stripe, sessionId: string | null): Promise<'done' | 'clear'> {
  if (!sessionId) return 'clear'
  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId)
    if (session.status === 'complete') {
      await fulfillCheckoutSession(admin, session)
      return 'done'
    }
    if (session.status === 'open') await stripe.checkout.sessions.expire(sessionId)
  } catch (error) {
    if (!missing(error)) throw error
  }
  return 'clear'
}

async function oneTimeSession(admin: Admin, stripe: Stripe, client: ClientRow, payment: Payment, to: ReturnTo) {
  if (payment.amount_cents < MIN_CENTS) throw new BillingError('That amount is too small to charge by card.')
  if ((await retireSession(admin, stripe, payment.stripe_checkout_session_id)) === 'done') return returnUrls(to).success_url
  const customer = await ensureCustomer(admin, stripe, client)
  const product = await ensureProduct(stripe)
  const metadata = { kind: 'payment', payment_id: payment.id, client_id: client.id, ...(payment.plan_id ? { plan_id: payment.plan_id } : {}) }
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    customer,
    client_reference_id: client.id,
    allowed_payment_method_types: ['card'],
    line_items: [{ quantity: 1, price_data: { currency: payment.currency, product, unit_amount: payment.amount_cents } }],
    payment_intent_data: { description: payment.description ?? PRODUCT_NAME, metadata },
    metadata,
    ...returnUrls(to),
  })
  if (!session.url) throw new BillingError('Checkout could not be opened. Try again.')
  await admin.from('payments').update({ stripe_checkout_session_id: session.id }).eq('id', payment.id).eq('status', 'pending')
  return session.url
}

/** The plan a client can pay to start, if there is one. */
export async function planAwaitingPayment(admin: Admin, clientId: string) {
  const { data: plan } = await admin.from('plans').select('*').eq('client_id', clientId).in('status', ['draft', 'pending']).maybeSingle()
  if (!plan || !plan.amount_cents || plan.amount_cents < MIN_CENTS) return null
  if (plan.type !== 'monthly_subscription' && plan.type !== 'session_pack') return null
  return plan
}

/**
 * Opens Checkout for the client's plan: the subscription, or the first
 * session pack. Returns the address to send the client to.
 */
export async function startPlanCheckout(clientId: string, to: ReturnTo): Promise<string> {
  const admin = createAdminClient()
  const stripe = getStripe()
  const client = await loadClient(admin, clientId)
  const plan = await planAwaitingPayment(admin, clientId)
  if (!plan) throw new BillingError('Nothing is due right now.')

  if (plan.type === 'session_pack') {
    // Store first: the pending payment exists before Checkout opens.
    let { data: payment } = await admin.from('payments').select('*').eq('plan_id', plan.id).eq('kind', 'one_time').eq('status', 'pending').order('created_at').limit(1).maybeSingle()
    if (!payment) {
      const created = await admin
        .from('payments')
        .insert({ client_id: client.id, coach_id: client.coach_id, plan_id: plan.id, kind: 'one_time', description: `Session pack, ${plan.sessions_included ?? 0} sessions`, amount_cents: plan.amount_cents!, currency: plan.currency, status: 'pending' })
        .select('*')
        .single()
      if (created.error || !created.data) throw new BillingError('The payment could not be started. Try again.')
      payment = created.data
    } else if (payment.amount_cents !== plan.amount_cents) {
      await admin.from('payments').update({ amount_cents: plan.amount_cents! }).eq('id', payment.id)
      payment = { ...payment, amount_cents: plan.amount_cents! }
    }
    await admin.from('plans').update({ status: 'pending' }).eq('id', plan.id)
    return oneTimeSession(admin, stripe, client, payment, to)
  }

  if ((await retireSession(admin, stripe, plan.stripe_checkout_session_id)) === 'done') return returnUrls(to).success_url
  const customer = await ensureCustomer(admin, stripe, client)
  const product = await ensureProduct(stripe)
  const price = await ensurePrice(admin, stripe, plan, client, product)
  const start = firstCharge(plan.first_charge_date)
  const metadata = { kind: 'plan', plan_id: plan.id, client_id: client.id }

  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    customer,
    client_reference_id: client.id,
    allowed_payment_method_types: ['card'],
    line_items: [{ price, quantity: 1 }],
    subscription_data: {
      description: PRODUCT_NAME,
      metadata,
      ...(start.mode === 'anchor' ? { billing_cycle_anchor: start.at, proration_behavior: 'none' as const } : {}),
      ...(start.mode === 'trial' ? { trial_end: start.at } : {}),
    },
    metadata,
    ...returnUrls(to),
  })
  if (!session.url) throw new BillingError('Checkout could not be opened. Try again.')

  // Store first. When money is due today a pending payment is stored too;
  // when the first charge is set for later, the pending plan is the record.
  const { data: stored } = await admin.from('payments').select('id').eq('plan_id', plan.id).eq('kind', 'subscription').eq('status', 'pending').is('stripe_invoice_id', null).limit(1).maybeSingle()
  if (start.mode === 'now') {
    const row = { amount_cents: plan.amount_cents!, currency: plan.currency, stripe_checkout_session_id: session.id }
    const saved = stored
      ? await admin.from('payments').update(row).eq('id', stored.id)
      : await admin.from('payments').insert({ ...row, client_id: client.id, coach_id: client.coach_id, plan_id: plan.id, kind: 'subscription', description: 'Blackline Coaching, subscription', status: 'pending' })
    if (saved.error) throw new BillingError('The payment could not be started. Try again.')
  } else if (stored) {
    await admin.from('payments').delete().eq('id', stored.id).eq('status', 'pending')
  }
  const { error } = await admin.from('plans').update({ status: 'pending', stripe_product_id: product, stripe_price_id: price, stripe_checkout_session_id: session.id }).eq('id', plan.id)
  if (error) throw new BillingError('The payment could not be started. Try again.')
  return session.url
}

/** Opens Checkout for one payment an admin has requested. */
export async function startPaymentCheckout(clientId: string, paymentId: string, to: ReturnTo = 'billing'): Promise<string> {
  const admin = createAdminClient()
  const stripe = getStripe()
  const client = await loadClient(admin, clientId)
  const { data: payment } = await admin.from('payments').select('*').eq('id', paymentId).eq('client_id', clientId).eq('kind', 'one_time').eq('status', 'pending').maybeSingle()
  if (!payment) throw new BillingError('That payment is no longer waiting.')
  return oneTimeSession(admin, stripe, client, payment, to)
}

/**
 * After the client comes back from Checkout: asks Stripe about the sessions
 * this server opened for them and settles any that finished. The webhook
 * does the same thing; whichever arrives first wins and the other is a no-op.
 */
export async function settleReturn(clientId: string) {
  const admin = createAdminClient()
  let stripe: Stripe
  try {
    stripe = getStripe()
  } catch {
    return
  }
  const [{ data: plans }, { data: payments }] = await Promise.all([
    admin.from('plans').select('stripe_checkout_session_id').eq('client_id', clientId).eq('status', 'pending').not('stripe_checkout_session_id', 'is', null),
    admin.from('payments').select('stripe_checkout_session_id').eq('client_id', clientId).eq('status', 'pending').not('stripe_checkout_session_id', 'is', null),
  ])
  const ids = Array.from(new Set([...(plans ?? []), ...(payments ?? [])].map((r) => r.stripe_checkout_session_id).filter((v): v is string => !!v)))
  for (const id of ids.slice(0, 5)) {
    try {
      const session = await stripe.checkout.sessions.retrieve(id)
      // The session must be the one this server made for this client.
      if (session.metadata?.client_id === clientId) await fulfillCheckoutSession(admin, session)
    } catch {
      // The webhook will settle it.
    }
  }
}

/* --------------------------- Customer Portal --------------------------- */

let portalConfig: { key: string; id: string } | null = null

/**
 * The Stripe Customer Portal, set up through the API so no dashboard step
 * is needed: clients can change their card and see invoices. They cannot
 * cancel or change the plan there; that goes through their coach.
 */
async function ensurePortalConfiguration(stripe: Stripe) {
  const key = process.env.STRIPE_SECRET_KEY ?? ''
  if (portalConfig?.key === key) return portalConfig.id
  const existing = await stripe.billingPortal.configurations.list({ active: true, limit: 100 })
  const found = existing.data.find((c) => c.metadata?.blackline === 'client-portal')
  const id =
    found?.id ??
    (
      await stripe.billingPortal.configurations.create({
        name: 'Blackline client portal',
        metadata: { blackline: 'client-portal' },
        business_profile: { headline: 'Blackline Method' },
        default_return_url: `${siteUrl()}/portal/billing`,
        features: {
          payment_method_update: { enabled: true },
          invoice_history: { enabled: true },
          customer_update: { enabled: true, allowed_updates: ['address', 'phone'] },
          subscription_cancel: { enabled: false },
          subscription_update: { enabled: false },
        },
      })
    ).id
  portalConfig = { key, id }
  return id
}

/** A short-lived address for the client's own Stripe Customer Portal. */
export async function customerPortalUrl(clientId: string): Promise<string> {
  const admin = createAdminClient()
  const stripe = getStripe()
  const client = await loadClient(admin, clientId)
  if (!client.stripe_customer_id) throw new BillingError('There is no billing to manage yet.')
  const configuration = await ensurePortalConfiguration(stripe)
  const session = await stripe.billingPortal.sessions.create({ customer: client.stripe_customer_id, configuration, return_url: `${siteUrl()}/portal/billing` })
  return session.url
}

/* ----------------------------- Admin actions ---------------------------- */

/** Ends a subscription: at the end of the paid period, or today. */
export async function cancelPlanSubscription(planId: string, when: 'period_end' | 'now' | 'undo') {
  const admin = createAdminClient()
  const stripe = getStripe()
  const { data: plan } = await admin.from('plans').select('*').eq('id', planId).maybeSingle()
  if (!plan?.stripe_subscription_id) throw new BillingError('This plan has no subscription to change.')
  const subscription =
    when === 'now'
      ? await stripe.subscriptions.cancel(plan.stripe_subscription_id)
      : await stripe.subscriptions.update(plan.stripe_subscription_id, { cancel_at_period_end: when === 'period_end' })
  const { applySubscription } = await import('@/lib/stripe/fulfill')
  await applySubscription(admin, subscription)
}

/**
 * Changes what a running subscription costs. The new amount starts at the
 * next renewal: nothing is charged or credited for the current period.
 */
export async function changeSubscriptionPrice(planId: string, amountCents: number) {
  if (!Number.isInteger(amountCents) || amountCents < MIN_CENTS) throw new BillingError('Enter an amount of at least $0.50.')
  const admin = createAdminClient()
  const stripe = getStripe()
  const { data: plan } = await admin.from('plans').select('*').eq('id', planId).maybeSingle()
  if (!plan?.stripe_subscription_id || !['active', 'past_due'].includes(plan.status)) throw new BillingError('This plan has no running subscription.')
  const client = await loadClient(admin, plan.client_id)
  const subscription = await stripe.subscriptions.retrieve(plan.stripe_subscription_id)
  const item = subscription.items.data[0]
  if (!item) throw new BillingError('The subscription could not be read. Try again.')
  const product = await ensureProduct(stripe)
  const price = await stripe.prices.create({
    product,
    currency: plan.currency,
    unit_amount: amountCents,
    recurring: { interval: (plan.billing_interval ?? 'month') as 'week' | 'month' | 'year' },
    nickname: client.full_name,
    metadata: { client_id: client.id, plan_id: plan.id },
  })
  await stripe.subscriptions.update(subscription.id, { items: [{ id: item.id, price: price.id }], proration_behavior: 'none' })
  const { error } = await admin.from('plans').update({ amount_cents: amountCents, stripe_price_id: price.id }).eq('id', plan.id)
  if (error) throw new BillingError('Stripe was updated, but the new amount could not be saved here. Reload and check the plan.')
}

/** Puts a plan that is waiting for its first payment back to a draft so it can be edited. */
export async function resetPendingPlan(planId: string) {
  const admin = createAdminClient()
  const { data: plan } = await admin.from('plans').select('*').eq('id', planId).maybeSingle()
  if (!plan || plan.status !== 'pending') throw new BillingError('Only a plan waiting for its first payment can be reopened.')
  const { data: waiting } = await admin.from('payments').select('id, stripe_checkout_session_id').eq('plan_id', plan.id).eq('status', 'pending')
  let stripe: Stripe | null = null
  try {
    stripe = getStripe()
  } catch {
    stripe = null
  }
  if (stripe) {
    for (const id of [plan.stripe_checkout_session_id, ...(waiting ?? []).map((w) => w.stripe_checkout_session_id)]) {
      if ((await retireSession(admin, stripe, id)) === 'done') throw new BillingError('The client has just paid. Reload the page.')
    }
  }
  await admin.from('payments').delete().eq('plan_id', plan.id).eq('status', 'pending')
  await admin.from('plans').update({ status: 'draft', stripe_checkout_session_id: null }).eq('id', plan.id).eq('status', 'pending')
}

/** Withdraws a payment request the client has not paid. */
export async function voidPendingPayment(paymentId: string) {
  const admin = createAdminClient()
  const { data: payment } = await admin.from('payments').select('*').eq('id', paymentId).eq('status', 'pending').maybeSingle()
  if (!payment) throw new BillingError('That payment is no longer waiting.')
  try {
    if ((await retireSession(admin, getStripe(), payment.stripe_checkout_session_id)) === 'done') throw new BillingError('The client has just paid this. Reload the page.')
  } catch (error) {
    if (error instanceof BillingError && error.message.startsWith('The client')) throw error
  }
  await admin.from('payments').update({ status: 'void' }).eq('id', payment.id).eq('status', 'pending')
}
