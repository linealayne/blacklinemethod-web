import { Brand } from './ui'
import { PendingArea } from './navigation'
import { PortalNav, type NavLink } from './PortalNav'
import { signOut } from '@/lib/portal/actions/auth'

/** The frame around every signed-in portal page. */
export function Shell({ links, badge, name, home, children }: { links: NavLink[]; badge?: string; name: string; home: string; children: React.ReactNode }) {
  return (
    <>
      <a href="#bl-main" className="bl-skip">
        Skip to content
      </a>
      <header className="fixed left-0 right-0 top-0 z-50 border-b border-hairline bg-black/85 backdrop-blur-md">
        <div className="bl-wrap flex h-[var(--bl-header)] items-center justify-between gap-6">
          <Brand href={home} />
          <PortalNav links={links} badge={badge} name={name} signOut={signOut} />
        </div>
      </header>
      <main id="bl-main" className="pt-[var(--bl-header)]">
        <PendingArea scope="/portal">{children}</PendingArea>
      </main>
    </>
  )
}

/** The frame for sign-in pages: the mark, one column, the page glow. */
export function AuthFrame({ label, title, children, foot }: { label: string; title: string; children: React.ReactNode; foot?: React.ReactNode }) {
  return (
    <div className="bl-page bl-page-plain flex min-h-[100svh] flex-col">
      <header className="bl-wrap flex h-[var(--bl-header)] flex-none items-center">
        <Brand href="/" />
      </header>
      <main id="bl-main" className="bl-wrap flex flex-1 flex-col justify-center pb-20 pt-6">
        <div className="w-full max-w-[26rem]">
          <p className="bl-label mb-4 text-tan">{label}</p>
          <h1 className="bl-h3">{title}</h1>
          <span className="bl-rule mb-8 mt-7" aria-hidden="true" />
          {children}
          {foot && <div className="mt-6 border-t border-hairline pt-4">{foot}</div>}
        </div>
      </main>
    </div>
  )
}
