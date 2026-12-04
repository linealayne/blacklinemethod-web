'use client'

import { PortalLink as Link } from '@/components/portal/PortalLink'
import { usePathname } from 'next/navigation'
import { usePendingPath } from './navigation'

/** One scrolling line of section labels; the current one carries the strand. */
export function Tabs({ tabs, label }: { tabs: { label: string; href: string; exact?: boolean }[]; label: string }) {
  const pathname = usePathname()
  const pending = usePendingPath()
  const on = (at: string, tab: { href: string; exact?: boolean }) => (tab.exact ? at === tab.href : at === tab.href || at.startsWith(`${tab.href}/`))
  // The lit tab moves on the click; aria-current waits for the page itself.
  const at = pending && tabs.some((tab) => on(pending, tab)) ? pending : pathname
  return (
    <nav className="blp-tabs" aria-label={label}>
      {tabs.map((tab) => {
        return (
          <Link key={tab.href} href={tab.href} className="blp-tab" aria-current={on(pathname, tab) ? 'page' : undefined} data-lit={on(at, tab) ? '' : undefined}>
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}
