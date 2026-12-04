'use client'

import { forwardRef, type ComponentProps } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { startNavigation } from './navigation'

/**
 * Pages that write "viewed" to the audit log as they render. Fetching one
 * because a pointer passed over its link would record a view nobody made.
 */
const RECORDS_A_VIEW = /^\/portal\/(?:labs|checkin)$|^\/portal\/admin\/clients\/[^/]+\/(?:labs|checkins)(?:\/|$)/

/**
 * Every link inside the portal. It fetches the page when someone is about to
 * open it (the pointer arrives, a finger lands, it takes focus), never just
 * because it is on screen: each fetch is a sign-in check and a set of
 * queries, and a list of clients would be one of those per row. Following it
 * answers at once (navigation.tsx). Use this instead of next/link in /portal.
 */
export const PortalLink = forwardRef<HTMLAnchorElement, Omit<ComponentProps<typeof Link>, 'prefetch' | 'href'> & { href: string }>(function PortalLink(
  { href, onPointerEnter, onTouchStart, onFocus, onClick, ...rest },
  ref
) {
  const router = useRouter()
  const warm = () => {
    // Does nothing when the page is already held and fresh.
    if (!RECORDS_A_VIEW.test(href.split(/[?#]/)[0])) router.prefetch(href)
  }
  return (
    <Link
      ref={ref}
      href={href}
      prefetch={false}
      onPointerEnter={(event) => {
        onPointerEnter?.(event)
        if (event.pointerType !== 'touch') warm()
      }}
      onTouchStart={(event) => {
        onTouchStart?.(event)
        warm()
      }}
      onFocus={(event) => {
        onFocus?.(event)
        warm()
      }}
      onClick={(event) => {
        onClick?.(event)
        const plain = !event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
        if (plain && (!rest.target || rest.target === '_self')) startNavigation(href, event.currentTarget)
      }}
      {...rest}
    />
  )
})
