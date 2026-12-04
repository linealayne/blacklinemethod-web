import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, supabaseConfigured } from '@/lib/supabase/env'
import { sealUser, USER_HEADER } from '@/lib/supabase/handoff'

/**
 * Runs for /portal only, so the public site stays static and untouched.
 * It refreshes the session cookie and keeps signed-out visitors out. Roles
 * are checked in the layouts and, finally, by row level security.
 */
const OPEN = ['/portal/login', '/portal/forgot', '/portal/auth/confirm']

function harden(response: NextResponse) {
  response.headers.set('Cache-Control', 'private, no-store')
  response.headers.set('X-Robots-Tag', 'noindex, nofollow')
  response.headers.set('Referrer-Policy', 'same-origin')
  response.headers.set('X-Frame-Options', 'DENY')
  return response
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const open = OPEN.includes(pathname)

  if (!supabaseConfigured) {
    if (pathname === '/portal/login') return harden(NextResponse.next({ request }))
    return harden(NextResponse.redirect(new URL('/portal/login', request.url)))
  }

  let response = NextResponse.next({ request })
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value))
      },
    },
  })

  // getUser() checks the token with the auth server. getSession() would
  // trust whatever the cookie says, so it is never used to decide access.
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const redirectTo = (path: string) => {
    const redirect = NextResponse.redirect(new URL(path, request.url))
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie))
    return harden(redirect)
  }

  if (!user && !open) return redirectTo('/portal/login')
  if (user && (pathname === '/portal/login' || pathname === '/portal/forgot')) return redirectTo('/portal')

  // Hand the answer to the page, so it is asked for once per request. The
  // header is always set or removed here: one sent by a browser never passes.
  const headers = new Headers(request.headers)
  const sealed = user ? await sealUser(user.id, request.cookies.getAll()) : null
  if (sealed) headers.set(USER_HEADER, sealed)
  else headers.delete(USER_HEADER)
  const onward = NextResponse.next({ request: { headers } })
  response.headers.forEach((value, name) => {
    if (!name.startsWith('x-middleware-') && name !== 'set-cookie') onward.headers.set(name, value)
  })
  response.cookies.getAll().forEach((cookie) => onward.cookies.set(cookie))
  return harden(onward)
}

export const config = {
  matcher: ['/portal', '/portal/:path*'],
}
