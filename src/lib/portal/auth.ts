import 'server-only'
import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

/**
 * Who is signed in. Cached for the length of one request. The profile is
 * read through row level security with the person's own session.
 */
export const getViewer = cache(async () => {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null
  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role, display_name, email, coach_id')
    .eq('id', user.id)
    .maybeSingle()
  return { supabase, user, profile }
})

/**
 * An admin. Both the owner and a coach are "Admin" in the interface; the
 * difference is only what the database lets each of them see. `isOwner`
 * may switch on extra controls for the owner, and must never be used to
 * show a coach that such controls exist.
 */
export async function requireStaff() {
  const viewer = await getViewer()
  if (!viewer) redirect('/portal/login')
  if (!viewer.profile) redirect('/portal/no-access')
  if (viewer.profile.role === 'client') redirect('/portal/home')
  return { ...viewer, profile: viewer.profile, isOwner: viewer.profile.role === 'owner' }
}

export const getMyClient = cache(async () => {
  const supabase = createClient()
  const { data } = await supabase.rpc('my_client')
  return data?.[0] ?? null
})

export const getMyOnboarding = cache(async (clientId: string) => {
  const supabase = createClient()
  const { data } = await supabase.from('onboarding').select('*').eq('client_id', clientId).maybeSingle()
  return data
})

/** A client. `onboarded: false` lets the onboarding flow itself through. */
export async function requireClient({ onboarded = true }: { onboarded?: boolean } = {}) {
  const viewer = await getViewer()
  if (!viewer) redirect('/portal/login')
  if (!viewer.profile) redirect('/portal/no-access')
  if (viewer.profile.role !== 'client') redirect('/portal/admin')
  const client = await getMyClient()
  if (!client) redirect('/portal/no-access')
  const onboarding = await getMyOnboarding(client.id)
  const done = onboarding?.step === 'done'
  if (onboarded && !done) redirect('/portal/onboarding')
  return { ...viewer, profile: viewer.profile, client, onboarding }
}
