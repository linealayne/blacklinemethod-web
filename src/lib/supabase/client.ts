'use client'

import { createBrowserClient } from '@supabase/ssr'
import type { Database } from './database.types'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './env'

/** Browser client. Used only for direct uploads to private storage. */
export function createClient() {
  return createBrowserClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
}
