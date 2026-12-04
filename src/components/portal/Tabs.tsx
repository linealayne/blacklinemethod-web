'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

/** One scrolling line of section labels; the current one carries the strand. */
export function Tabs({ tabs, label }: { tabs: { label: string; href: string; exact?: boolean }[]; label: string }) {
  const pathname = usePathname()
  return (
    <nav className="blp-tabs" aria-label={label}>
      {tabs.map((tab) => {
        const current = tab.exact ? pathname === tab.href : pathname === tab.href || pathname.startsWith(`${tab.href}/`)
        return (
          <Link key={tab.href} href={tab.href} className="blp-tab" aria-current={current ? 'page' : undefined}>
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}
