import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requireStaff } from '@/lib/portal/auth'
import { moment } from '@/lib/portal/format'
import { Empty, Page, Panel } from '@/components/portal/ui'

export const metadata: Metadata = { title: 'Activity' }

const ENTITY: Record<string, string> = { lab_report: 'lab report', lab_marker: 'lab marker', lab_file: 'lab file', checkin: 'check-in', checkin_photo: 'check-in photo' }
const VERB: Record<string, string> = { view: 'Viewed', download: 'Opened', create: 'Added', update: 'Changed', delete: 'Deleted' }
const PAGE = 100

/** The audit log of lab and check-in access. The owner alone can read it. */
export default async function Activity({ searchParams }: { searchParams: { page?: string } }) {
  const { supabase, isOwner } = await requireStaff()
  if (!isOwner) notFound()
  const page = Math.max(0, Number.parseInt(searchParams.page ?? '0', 10) || 0)

  const { data: rows } = await supabase
    .from('audit_log')
    .select('id, at, actor_id, actor_role, action, entity, client_id')
    .order('at', { ascending: false })
    .range(page * PAGE, page * PAGE + PAGE)
  const list = (rows ?? []).slice(0, PAGE)
  const more = (rows ?? []).length > PAGE

  const actorIds = Array.from(new Set(list.map((r) => r.actor_id).filter((v): v is string => !!v)))
  const clientIds = Array.from(new Set(list.map((r) => r.client_id).filter((v): v is string => !!v)))
  const [{ data: actors }, { data: clients }] = await Promise.all([
    actorIds.length ? supabase.from('profiles').select('id, display_name').in('id', actorIds) : Promise.resolve({ data: [] as { id: string; display_name: string }[] }),
    clientIds.length ? supabase.from('clients').select('id, full_name').in('id', clientIds) : Promise.resolve({ data: [] as { id: string; full_name: string }[] }),
  ])
  const actorName = new Map((actors ?? []).map((a) => [a.id, a.display_name]))
  const clientName = new Map((clients ?? []).map((c) => [c.id, c.full_name]))

  return (
    <Page label="Audit log" title="Activity." lead="Every time lab results or check-ins are viewed, opened or changed, and by whom. Entries cannot be edited or removed. No health values are recorded here.">
      <Panel title={page === 0 ? 'Most recent' : `Page ${page + 1}`} flush>
        {list.length === 0 ? (
          <Empty>Nothing recorded yet.</Empty>
        ) : (
          <div className="blp-rows">
            {list.map((row) => (
              <div key={row.id} className="blp-row grid-cols-1 sm:grid-cols-[11rem_minmax(0,1fr)]">
                <span className="blp-dim tabular-nums">{moment(row.at, true)}</span>
                <span className="blp-text break-words">
                  <span className="text-offwhite">{(row.actor_id && actorName.get(row.actor_id)) || (row.actor_role === 'client' ? 'The client' : 'The system')}</span>
                  {' · '}
                  {VERB[row.action] ?? row.action} a {ENTITY[row.entity] ?? row.entity}
                  {row.client_id ? ` for ${clientName.get(row.client_id) ?? 'a removed client'}` : ''}
                </span>
              </div>
            ))}
          </div>
        )}
      </Panel>
      <div className="flex flex-wrap gap-x-8">
        {page > 0 && (
          <Link href={`/portal/admin/activity?page=${page - 1}`} className="bl-label inline-flex min-h-[44px] items-center hover:text-offwhite">
            Newer
          </Link>
        )}
        {more && (
          <Link href={`/portal/admin/activity?page=${page + 1}`} className="bl-label inline-flex min-h-[44px] items-center hover:text-offwhite">
            Older
          </Link>
        )}
      </div>
    </Page>
  )
}
