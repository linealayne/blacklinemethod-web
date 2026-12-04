import 'server-only'
import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'
import { SUPABASE_URL } from './env'

/**
 * The service client. It bypasses row level security, so it is used only for
 * the few things the signed-in person's own client cannot do: creating
 * invites, writing onboarding and payment rows, and the Stripe webhook.
 * Every caller must first prove, with the person's own client, that they may
 * act on the row in question. Never import this from a client component.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY
  if (!SUPABASE_URL || !key) throw new Error('Supabase is not configured on the server.')
  return createClient<Database>(SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}
