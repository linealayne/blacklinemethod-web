'use client'

import { useRouter } from 'next/navigation'
import { startNavigation } from './navigation'

/**
 * A search form that changes the page in place. Without JavaScript it is an
 * ordinary GET form.
 */
export function FilterForm({ action, className, children }: { action: string; className?: string; children: React.ReactNode }) {
  const router = useRouter()
  return (
    <form
      method="get"
      action={action}
      className={className}
      onSubmit={(event) => {
        event.preventDefault()
        const query = new URLSearchParams()
        new FormData(event.currentTarget).forEach((value, key) => {
          if (typeof value === 'string' && value.trim()) query.set(key, value.trim())
        })
        const href = query.size ? `${action}?${query}` : action
        startNavigation(href)
        router.push(href)
      }}
    >
      {children}
    </form>
  )
}
