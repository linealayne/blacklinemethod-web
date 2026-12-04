import 'server-only'

/**
 * The public origin, used for links in emails and Stripe return addresses.
 * Read from configuration, never from the request, so a forged Host header
 * cannot point a sign-in link somewhere else.
 */
export function siteUrl() {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, '')
  if (explicit) return explicit
  if (process.env.VERCEL_ENV === 'production' && process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  }
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`
  return 'http://localhost:3018'
}
