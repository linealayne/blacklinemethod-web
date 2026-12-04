import { getDb, requireStaff } from '@/lib/portal/auth'
import { moment } from '@/lib/portal/format'
import { Notes } from '@/components/portal/Notes'

export default async function ClientNotes({ params }: { params: { id: string } }) {
  const [, { data: notes }] = await Promise.all([requireStaff(), getDb().from('client_notes').select('id, body, created_at').eq('client_id', params.id).order('created_at', { ascending: false })])
  return <Notes clientId={params.id} notes={(notes ?? []).map((note) => ({ id: note.id, body: note.body, when: moment(note.created_at, true) }))} />
}
