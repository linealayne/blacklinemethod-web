import { PortalLink as Link } from '@/components/portal/PortalLink'
import type { Coach } from '@/lib/portal/admin-data'

/**
 * The owner's coach filter (All, then each admin). A server component that
 * is only ever rendered for the owner, so none of it reaches a coach's
 * browser. `params` are the other query values to keep.
 */
export function CoachFilter({ base, coaches, current, params = {} }: { base: string; coaches: Coach[]; current: string | null; params?: Record<string, string | undefined> }) {
  const href = (coach: string | null) => {
    const query = new URLSearchParams()
    Object.entries(params).forEach(([key, value]) => value && query.set(key, value))
    if (coach) query.set('coach', coach)
    const qs = query.toString()
    return qs ? `${base}?${qs}` : base
  }
  const options: { id: string | null; label: string }[] = [{ id: null, label: 'All' }, ...coaches.map((c) => ({ id: c.id, label: c.display_name }))]
  return (
    <nav aria-label="Coach" className="flex flex-wrap items-center gap-x-1 gap-y-2">
      <span className="bl-label mr-3">Coach</span>
      {options.map((option) => {
        const active = option.id === current
        return (
          <Link
            key={option.id ?? 'all'}
            href={href(option.id)}
            aria-current={active ? 'true' : undefined}
            className={[
              'bl-label inline-flex min-h-[44px] items-center border px-4 transition-colors duration-600',
              active ? 'border-offwhite/60 text-offwhite' : 'border-hairline hover:border-offwhite/40 hover:text-offwhite',
            ].join(' ')}
          >
            {option.label}
          </Link>
        )
      })}
    </nav>
  )
}
