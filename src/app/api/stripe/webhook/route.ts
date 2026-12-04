import { NextResponse } from 'next/server'
import type Stripe from 'stripe'
import { createAdminClient } from '@/lib/supabase/admin'
import { handleStripeEvent } from '@/lib/stripe/fulfill'
import { getStripe, stripeConfigured, stripeMode } from '@/lib/stripe/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Stripe's webhook. Nothing is believed until the signature on the raw body
 * checks out against STRIPE_WEBHOOK_SECRET. Each event id is stored first,
 * so a repeat delivery is acknowledged and not processed twice. A failure
 * answers 500 and Stripe sends the event again.
 */
export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!secret || !stripeConfigured()) return NextResponse.json({ error: 'Billing is not connected.' }, { status: 503 })

  const signature = request.headers.get('stripe-signature')
  const body = await request.text()
  if (!signature) return NextResponse.json({ error: 'Missing signature.' }, { status: 400 })

  let event: Stripe.Event
  try {
    event = getStripe().webhooks.constructEvent(body, signature, secret)
  } catch {
    return NextResponse.json({ error: 'Signature check failed.' }, { status: 400 })
  }

  // A test event never touches live records, and the other way round.
  if (event.livemode !== (stripeMode() === 'live')) return NextResponse.json({ received: true, ignored: 'mode' })

  const admin = createAdminClient()
  const { error: stored } = await admin.from('stripe_events').insert({ id: event.id, type: event.type })
  if (stored) {
    if (stored.code !== '23505') return NextResponse.json({ error: 'Could not record the event.' }, { status: 500 })
    const { data: seen } = await admin.from('stripe_events').select('processed_at').eq('id', event.id).maybeSingle()
    if (seen?.processed_at) return NextResponse.json({ received: true, duplicate: true })
    // Seen before but never finished: run it again. The handlers are idempotent.
  }

  try {
    await handleStripeEvent(admin, event)
  } catch (error) {
    // Ids only. Never a name, an email, or an amount in the logs.
    console.error('[stripe webhook] failed', event.type, event.id, error instanceof Error ? error.message : '')
    return NextResponse.json({ error: 'Handler failed.' }, { status: 500 })
  }

  await admin.from('stripe_events').update({ processed_at: new Date().toISOString() }).eq('id', event.id)
  return NextResponse.json({ received: true })
}
