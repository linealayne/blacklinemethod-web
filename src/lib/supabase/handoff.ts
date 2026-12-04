/**
 * One sign-in check per request.
 *
 * The middleware asks the auth server who this is (getUser()). Without this
 * file the page asked again a moment later, for the same request. Instead the
 * middleware passes its answer on in a request header, signed with the server
 * key and tied to the exact session cookies the request carries.
 *
 *   - The middleware always overwrites or removes the header, so nothing a
 *     browser sends under this name survives.
 *   - The signature needs the server key, so a header made anywhere else is
 *     worthless even if it did reach a page.
 *   - It covers the session cookies. If they differ (someone signed in or out
 *     inside this very request), it does not match and the page asks the auth
 *     server itself.
 *
 * Nothing here reads getSession() or trusts what a cookie says. Every query
 * still runs as the cookie's own user under row level security.
 * Works in both the middleware and the Node runtime (Web Crypto only).
 */
export const USER_HEADER = 'x-blp-user'

type Cookie = { name: string; value: string }

const encoder = new TextEncoder()

async function signingKey() {
  const secret = process.env.SUPABASE_SECRET_KEY
  if (!secret) return null
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

const message = (userId: string, cookies: Cookie[]) =>
  encoder.encode(
    JSON.stringify([
      'blackline-portal-user-v1',
      userId,
      cookies
        .filter((c) => c.name.startsWith('sb-'))
        .map((c) => [c.name, c.value])
        .sort((a, b) => (a[0] < b[0] ? -1 : 1)),
    ])
  )

/** For the middleware, only ever with an id getUser() has just returned. */
export async function sealUser(userId: string, cookies: Cookie[]): Promise<string | null> {
  const key = await signingKey()
  if (!key) return null
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, message(userId, cookies)))
  return `${userId}.${Array.from(signature, (b) => b.toString(16).padStart(2, '0')).join('')}`
}

/** The id the middleware verified for this request, or null: then ask the auth server. */
export async function openUser(header: string | null, cookies: Cookie[]): Promise<string | null> {
  const [userId, hex] = (header ?? '').split('.')
  if (!userId || !/^[0-9a-f]{64}$/.test(hex ?? '')) return null
  const key = await signingKey()
  if (!key) return null
  const signature = Uint8Array.from(hex.match(/../g)!, (b) => parseInt(b, 16))
  return (await crypto.subtle.verify('HMAC', key, signature, message(userId, cookies))) ? userId : null
}
