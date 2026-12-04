'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { supabaseConfigured } from '@/lib/supabase/env'
import { confirmUrl, emails, sendPortalEmail } from '@/lib/portal/email'
import type { FormState } from '@/components/portal/forms'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const LINK_COOLDOWN_MS = 60_000
const MIN_PASSWORD = 10

export async function signIn(_: FormState, data: FormData): Promise<FormState> {
  if (!supabaseConfigured) return { error: 'The portal is not connected yet.' }
  const email = String(data.get('email') ?? '').trim().toLowerCase()
  const password = String(data.get('password') ?? '')
  if (!EMAIL.test(email) || !password) return { error: 'Enter your email and password.' }

  const supabase = createClient()
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  // One message for every failure, so the form never confirms that an account exists.
  if (error) return { error: 'That email and password do not match.' }
  redirect('/portal')
}

/**
 * "Set or reset your password." Sends a one-time link, built here as a
 * token hash that /portal/auth/confirm verifies. It answers the same way
 * whether or not the address has an account. There is no public sign-up:
 * a link is only ever sent to someone who was invited, or to an admin on
 * the allowlist setting up their access for the first time.
 */
export async function requestLink(_: FormState, data: FormData): Promise<FormState> {
  const done: FormState = { ok: 'If that address has portal access, a link is on its way. Check your inbox.' }
  if (!supabaseConfigured) return { error: 'The portal is not connected yet.' }
  const email = String(data.get('email') ?? '').trim().toLowerCase()
  if (!EMAIL.test(email)) return { error: 'Enter a valid email address.' }

  let admin
  try {
    admin = createAdminClient()
  } catch {
    return { error: 'The portal is not connected yet.' }
  }

  let type: 'recovery' | 'invite' = 'recovery'
  let link = await admin.auth.admin.generateLink({ type: 'recovery', email })
  if (link.error || !link.data?.properties?.hashed_token) {
    // No account. Only an allowlisted admin may start one from here.
    const { data: staff } = await admin.from('staff_allowlist').select('email').eq('email', email).maybeSingle()
    if (!staff) return done
    type = 'invite'
    link = await admin.auth.admin.generateLink({ type: 'invite', email })
    if (link.error || !link.data?.properties?.hashed_token) return done
  }

  const user = link.data.user
  const last = Number((user?.app_metadata as Record<string, unknown> | undefined)?.portal_link_sent_at ?? 0)
  if (Date.now() - last < LINK_COOLDOWN_MS) return done
  if (user) {
    await admin.auth.admin.updateUserById(user.id, { app_metadata: { ...user.app_metadata, portal_link_sent_at: Date.now() } })
  }

  const url = confirmUrl(link.data.properties.hashed_token, type)
  const [subject, message] = type === 'invite' ? emails.adminInvite(url) : emails.recovery(url)
  await sendPortalEmail(email, subject, message)
  return done
}

/**
 * Verifies the token hash from an emailed link. It runs from a button press,
 * not on page load, so a mail scanner that opens the link cannot use it up.
 */
export async function confirmLink(data: FormData) {
  const tokenHash = String(data.get('token_hash') ?? '')
  const type = String(data.get('type') ?? '')
  if (!tokenHash || !['invite', 'recovery', 'magiclink'].includes(type)) redirect('/portal/auth/confirm?expired=1')

  const supabase = createClient()
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: type as 'invite' | 'recovery' | 'magiclink' })
  if (error) redirect('/portal/auth/confirm?expired=1')
  redirect(type === 'magiclink' ? '/portal' : '/portal/set-password')
}

export async function setPassword(_: FormState, data: FormData): Promise<FormState> {
  const password = String(data.get('password') ?? '')
  const again = String(data.get('confirm') ?? '')
  if (password.length < MIN_PASSWORD) return { error: `Use at least ${MIN_PASSWORD} characters.` }
  if (password !== again) return { error: 'The two passwords do not match.' }

  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/portal/login')

  const { error } = await supabase.auth.updateUser({ password })
  if (error) {
    return { error: error.code === 'same_password' ? 'Choose a password you have not used here before.' : 'That password was not accepted. Try a longer one.' }
  }
  redirect('/portal')
}

export async function signOut() {
  const supabase = createClient()
  await supabase.auth.signOut()
  redirect('/portal/login')
}
