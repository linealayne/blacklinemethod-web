import 'server-only'
import { cache } from 'react'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { openUser, USER_HEADER } from '@/lib/supabase/handoff'

/** One Supabase client per page render, always the signed-in person's own. */
export const getDb = cache(() => createClient())

/**
 * The signed-in person's id, as checked by the auth server for this request.
 * The middleware has already asked (getUser()) and passes the answer on,
 * signed; if that does not match this request's session, ask again. Never
 * getSession().
 */
async function verifiedUserId() {
  const handed = await openUser(headers().get(USER_HEADER), cookies().getAll())
  if (handed) return handed
  const { data } = await getDb().auth.getUser()
  return data.user?.id ?? null
}

/**
 * Who is signed in. Cached for the length of one request. The profile is
 * read through row level security with the person's own session.
 */
export const getViewer = cache(async () => {
  const supabase = getDb()
  const userId = await verifiedUserId()
  if (!userId) return null
  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role, display_name, email, coach_id')
    .eq('id', userId)
    .maybeSingle()
  return { supabase, userId, profile }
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
  const { data } = await getDb().rpc('my_client')
  return data?.[0] ?? null
})

/** Row level security gives a client their own onboarding row and no other. */
const getMyOnboarding = cache(async () => {
  const { data } = await getDb().from('onboarding').select('*').limit(2)
  return data ?? []
})

/**
 * A client. `onboarded: false` lets the onboarding flow itself through.
 * The three reads are independent under row level security, so they go out
 * together. The answers are used only once the person is known to be a client.
 */
export const requireClient = async ({ onboarded = true }: { onboarded?: boolean } = {}) => {
  const [viewer, client, rows] = await Promise.all([getViewer(), getMyClient(), getMyOnboarding()])
  if (!viewer) redirect('/portal/login')
  if (!viewer.profile) redirect('/portal/no-access')
  if (viewer.profile.role !== 'client') redirect('/portal/admin')
  if (!client) redirect('/portal/no-access')
  const onboarding = rows.find((row) => row.client_id === client.id) ?? null
  if (onboarded && onboarding?.step !== 'done') redirect('/portal/onboarding')
  return { ...viewer, profile: viewer.profile, client, onboarding }
}
