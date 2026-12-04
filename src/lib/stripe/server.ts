import 'server-only'
import Stripe from 'stripe'

/**
 * The Stripe client. Server only: the secret key never leaves the server,
 * and nothing in this folder may be imported from a client component.
 *
 * This is the NEW "Blackline Method" Stripe account. The old account that
 * Trainerize ran is not used by this code at all.
 */
const key = () => process.env.STRIPE_SECRET_KEY ?? ''

export const stripeConfigured = () => /^(sk|rk)_(test|live)_\w+/.test(key())
/** 'test' until the live keys are swapped in. */
export const stripeMode = (): 'test' | 'live' => (key().includes('_live_') ? 'live' : 'test')

/** An error whose message is written for the person looking at the screen. */
export class BillingError extends Error {}

let cached: { key: string; stripe: Stripe } | null = null

export function getStripe() {
  if (!stripeConfigured()) throw new BillingError('Billing is not connected yet.')
  if (!cached || cached.key !== key()) cached = { key: key(), stripe: new Stripe(key(), { maxNetworkRetries: 2 }) }
  return cached.stripe
}
