import 'server-only'
import { randomBytes } from 'node:crypto'
import type { createAdminClient } from '@/lib/supabase/admin'

type Admin = ReturnType<typeof createAdminClient>
type LinkType = 'invite' | 'recovery'

/**
 * Makes a one-time sign-in link, trying each type in order.
 *
 * If the address has never been confirmed, whatever password is on the
 * account was set by someone who has not proved they own the inbox (a
 * stranger could have registered it first). It is replaced with a random one
 * before the link is made, so confirming the address can never switch on a
 * password its owner did not choose.
 */
export async function oneTimeLink(admin: Admin, email: string, order: LinkType[]) {
  const make = async (type: LinkType) => {
    const { data, error } = await admin.auth.admin.generateLink({ type, email })
    const token = data?.properties?.hashed_token
    return error || !token || !data.user ? null : { type, token, user: data.user }
  }
  for (const type of order) {
    const link = await make(type)
    if (!link) continue
    if (link.user.email_confirmed_at) return link
    const { error } = await admin.auth.admin.updateUserById(link.user.id, { password: randomBytes(36).toString('base64url') })
    if (error) return null
    // Changing a password can cancel outstanding links, so make a fresh one.
    return (await make(type)) ?? (await make('recovery'))
  }
  return null
}
