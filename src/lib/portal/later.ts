import 'server-only'
import { waitUntil } from '@vercel/functions'

/**
 * Work the person does not need to wait for (a notification email). The
 * answer goes back first; the platform keeps the function alive until this
 * finishes. Only for things whose failure is logged and not shown: an invite
 * still waits, because its result is the answer.
 */
export function later(work: () => Promise<unknown>) {
  waitUntil(
    work().catch((error) => {
      console.error('[portal] background work failed', error instanceof Error ? error.name : '')
    })
  )
}
