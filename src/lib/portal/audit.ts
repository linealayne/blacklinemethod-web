import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'

/**
 * Records that the signed-in person looked at a client's lab or check-in
 * data. The database stamps who and when (audit_stamp), and refuses the row
 * unless they are allowed to see that client. Never pass a health value.
 */
export async function logView(supabase: SupabaseClient<Database>, entity: 'lab_report' | 'checkin', clientId: string, entityId?: string) {
  await supabase.from('audit_log').insert({ action: 'view', entity, client_id: clientId, entity_id: entityId ?? null })
}

/** The address of a private file, served through the signed-URL route. */
export function fileHref(bucket: 'lab-files' | 'checkin-photos' | 'documents', path: string) {
  return `/portal/files/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`
}
