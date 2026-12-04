import 'server-only'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import type { Database } from './database.types'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './env'

/**
 * The signed-in person's own client. Every query made with it passes through
 * row level security, so it can only ever return what that person may see.
 * This is the default for all portal reads and writes.
 */
export function createClient() {
  const store = cookies()
  return createServerClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options))
        } catch {
          // Called while rendering a server component, where cookies are
          // read-only. The middleware refreshes the session instead.
        }
      },
    },
  })
}
