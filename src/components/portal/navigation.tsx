'use client'

import { Suspense, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { Skeleton } from './Skeleton'

/**
 * The instant answer to a click on a portal link.
 *
 * The pressed link and the navigation marker light at once. If the new page
 * has not arrived within a blink, a skeleton takes the place of the part of
 * the screen that is changing: the whole page, or only the section under a
 * client's or the settings tabs.
 *
 * This is done in the browser and NOT with loading.tsx files, on purpose.
 * A loading.tsx puts a Suspense boundary around the page, so the server has
 * already answered "200" before it knows whether the page exists or who may
 * see it. Tried here: another coach's client and the owner-only pages came
 * back 200 instead of 404. Do not add a loading.tsx under /portal.
 *
 * The page is hidden, not unmounted, so nothing typed is lost if a
 * navigation falls through.
 */

/** A page that is already warm arrives sooner than this and never flashes a skeleton. */
const SKELETON_AFTER_MS = 60
/** A navigation that never lands (offline, an error) gives the page back. */
const GIVE_UP_MS = 12_000

interface Going {
  /** path and query */
  to: string
  path: string
  /** the section that changes: the longest mounted one the address is inside */
  scope: string
  slow: boolean
}

let going: Going | null = null
let pressed: HTMLElement | null = null
let timers: number[] = []
const scopes = new Map<string, number>()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((listener) => listener())
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
const inside = (path: string, scope: string) => path === scope || path.startsWith(`${scope}/`)

function finish() {
  timers.forEach((timer) => window.clearTimeout(timer))
  timers = []
  pressed?.removeAttribute('data-going')
  pressed = null
  if (!going) return
  going = null
  emit()
}

/** Call as a portal navigation starts. `from` is the link that was pressed. */
export function startNavigation(href: string, from?: HTMLElement) {
  const url = new URL(href, window.location.href)
  if (url.origin !== window.location.origin || !inside(url.pathname, '/portal')) return
  if (url.pathname === window.location.pathname && url.search === window.location.search) return
  finish()
  const scope = Array.from(scopes.keys())
    .filter((s) => inside(url.pathname, s))
    .sort((a, b) => b.length - a.length)[0]
  going = { to: url.pathname + url.search, path: url.pathname, scope: scope ?? '/portal', slow: false }
  pressed = from ?? null
  pressed?.setAttribute('data-going', '')
  timers = [
    window.setTimeout(() => {
      if (!going) return
      going = { ...going, slow: true }
      if (going.scope === '/portal') window.scrollTo(0, 0)
      emit()
    }, SKELETON_AFTER_MS),
    window.setTimeout(finish, GIVE_UP_MS),
  ]
  emit()
}

const useGoing = () =>
  useSyncExternalStore(
    subscribe,
    () => going,
    () => null
  )

/** The path on its way, so the navigation marker can move on the click. */
export const usePendingPath = () => useGoing()?.path ?? null

/** Notices the new page. Runs before the browser paints it. */
function Arrival({ onArrive }: { onArrive: () => void }) {
  const pathname = usePathname()
  const here = `${pathname}?${useSearchParams().toString()}`
  useLayoutEffect(() => {
    onArrive()
    finish()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [here])
  return null
}

/**
 * Wraps the part of the screen that changes. `scope` is the address it
 * belongs to: `/portal` for the page, a client's address for their sections.
 */
export function PendingArea({ scope, children }: { scope: string; children: React.ReactNode }) {
  const now = useGoing()
  const page = useRef<HTMLDivElement>(null)
  const pending = Boolean(now?.slow && now.scope === scope)

  useEffect(() => {
    scopes.set(scope, (scopes.get(scope) ?? 0) + 1)
    window.addEventListener('popstate', finish)
    return () => {
      const left = (scopes.get(scope) ?? 1) - 1
      if (left > 0) scopes.set(scope, left)
      else scopes.delete(scope)
      window.removeEventListener('popstate', finish)
    }
  }, [scope])

  return (
    <>
      <Suspense fallback={null}>
        {/* Shown again by hand first, so the router can scroll to it (or to a #row) as it lands. */}
        <Arrival onArrive={() => page.current?.removeAttribute('hidden')} />
      </Suspense>
      {pending && now && <Skeleton path={now.path} section={scope !== '/portal'} />}
      <div ref={page} hidden={pending} className={scope === '/portal' ? undefined : 'space-y-8'}>
        {children}
      </div>
    </>
  )
}
