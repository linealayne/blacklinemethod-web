'use client'

import { useCallback, useEffect, useState } from 'react'
import { PortalLink as Link } from '@/components/portal/PortalLink'
import { usePathname } from 'next/navigation'
import { useFormStatus } from 'react-dom'
import { Menu, X } from 'lucide-react'
import { usePendingPath } from './navigation'

export interface NavLink {
  label: string
  href: string
  /** current only on an exact match (the section's index page) */
  exact?: boolean
  /** the section it stands for, when the link opens a page inside it */
  section?: string
}

function SignOut({ className }: { className: string }) {
  const { pending } = useFormStatus()
  return (
    <button type="submit" aria-disabled={pending || undefined} aria-busy={pending} className={`bl-label min-h-[44px] whitespace-nowrap ${className}`}>
      {pending ? 'Signing out' : 'Sign out'}
    </button>
  )
}

/**
 * The portal's navigation. Links arrive from the server layout, so this
 * component holds no knowledge of who may see what. From 1280px the links
 * sit in the header; below that they open as a full-screen menu, like the
 * public site's.
 */
export function PortalNav({ links, badge, name, signOut }: { links: NavLink[]; badge?: string; name: string; signOut: () => Promise<void> }) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const pending = usePendingPath()
  const on = (at: string, link: NavLink) => {
    const base = link.section ?? link.href
    return at === base || (!link.exact && at.startsWith(`${base}/`))
  }
  const isCurrent = (link: NavLink) => on(pathname, link)
  // The marker moves on the click; aria-current waits for the page itself.
  const isLit = (link: NavLink) => on(pending ?? pathname, link)

  const close = useCallback(() => setOpen(false), [])

  useEffect(() => {
    setOpen(false)
  }, [pathname])

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open])

  return (
    <>
      <div className="hidden items-center gap-9 xl:flex">
        <nav className="flex items-center gap-7" aria-label="Portal">
          {links.map((link) => {
            const current = isCurrent(link)
            const lit = isLit(link)
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={current ? 'page' : undefined}
                className={[
                  'group relative inline-flex items-center gap-2 whitespace-nowrap py-3',
                  'font-sans text-[10.5px] font-medium uppercase tracking-[0.2em] transition-colors duration-600',
                  lit ? 'text-offwhite' : 'text-label hover:text-offwhite',
                ].join(' ')}
              >
                <span
                  aria-hidden="true"
                  className={[
                    'h-[4px] w-[4px] rounded-full bg-teal shadow-[0_0_8px_1px_rgb(var(--bl-teal-rgb)/0.7)] transition-[opacity,transform] duration-600 ease-lux',
                    lit ? 'scale-100 opacity-100' : 'scale-0 opacity-0',
                  ].join(' ')}
                />
                <span className="bl-underline pb-1">{link.label}</span>
              </Link>
            )
          })}
        </nav>
        <div className="flex items-center gap-5 border-l border-hairline pl-7">
          {badge && <span className="bl-label border border-hairline px-2.5 py-1.5 text-tan">{badge}</span>}
          <span className="blp-dim max-w-[10rem] truncate">{name}</span>
          <form action={signOut}>
            <SignOut className="transition-colors duration-600 hover:text-offwhite" />
          </form>
        </div>
      </div>

      <div className="flex items-center gap-3 xl:hidden">
        {badge && <span className="bl-label border border-hairline px-2.5 py-1.5 text-tan">{badge}</span>}
        <button
          type="button"
          className="-mr-3 p-3 text-offwhite/85 transition-colors duration-600 hover:text-offwhite"
          onClick={() => setOpen(true)}
          aria-label="Open menu"
          aria-expanded={open}
          aria-controls="blp-menu"
        >
          <Menu size={20} strokeWidth={1} />
        </button>
      </div>

      <div id="blp-menu" className={['blp-menu fixed inset-0 z-[100] flex-col bg-ink xl:hidden', open ? 'is-open' : ''].join(' ')} role="dialog" aria-modal="true" aria-label="Portal menu">
        <div className="bl-wrap flex h-[var(--bl-header)] flex-none items-center justify-between border-b border-hairline">
          <span className="bl-wordmark text-offwhite">BLACKLINE</span>
          <button type="button" className="-mr-3 p-3 text-offwhite/80 transition-colors duration-600 hover:text-offwhite" onClick={close} aria-label="Close menu">
            <X size={20} strokeWidth={1} />
          </button>
        </div>
        <nav className="bl-wrap flex flex-1 flex-col justify-center gap-1 overflow-y-auto py-6" aria-label="Portal, menu">
          {links.map((link) => {
            const current = isCurrent(link)
            return (
              <div key={link.href} className="border-b border-hairline/70 py-1.5">
                <Link
                  href={link.href}
                  aria-current={current ? 'page' : undefined}
                  onClick={close}
                  className="bl-serif-caps flex items-center justify-between text-[1.55rem] leading-[1.7] tracking-[0.08em] transition-opacity duration-600 hover:opacity-70"
                >
                  {link.label}
                  {current && <span aria-hidden="true" className="h-[6px] w-[6px] rounded-full bg-teal shadow-[0_0_10px_2px_rgb(var(--bl-teal-rgb)/0.6)]" />}
                </Link>
              </div>
            )
          })}
        </nav>
        <div className="bl-wrap flex flex-none items-center justify-between gap-4 border-t border-hairline py-5">
          <span className="blp-dim min-w-0 truncate">{name}</span>
          <form action={signOut}>
            <SignOut className="text-offwhite" />
          </form>
        </div>
      </div>
    </>
  )
}
