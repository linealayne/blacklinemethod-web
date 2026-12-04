import type { Metadata } from 'next'
import { PortalLink as Link } from '@/components/portal/PortalLink'
import { getDb, requireStaff } from '@/lib/portal/auth'
import { coachList, pickCoach } from '@/lib/portal/admin-data'
import { day, moment } from '@/lib/portal/format'
import { CoachFilter } from '@/components/portal/CoachFilter'
import { Empty, Page, Panel, Status } from '@/components/portal/ui'

export const metadata: Metadata = { title: 'Check-ins' }

export default async function CheckinQueue({ searchParams }: { searchParams: { coach?: string } }) {
  const supabase = getDb()
  const people = Promise.all([requireStaff(), coachList(supabase)])
  // Only the owner's filter has to wait for who is asking; every other query
  // below goes out beside that check, and row level security limits it.
  const coach = searchParams.coach ? await people.then(([staff, list]) => pickCoach(staff.isOwner, list, searchParams.coach)) : null

  let waitingQ = supabase.from('checkins').select('id, client_id, week_start, submitted_at, clients!inner(full_name, coach_id)').is('reviewed_at', null).order('submitted_at')
  let recentQ = supabase
    .from('checkins')
    .select('id, client_id, week_start, reviewed_at, clients!inner(full_name, coach_id)')
    .not('reviewed_at', 'is', null)
    .order('reviewed_at', { ascending: false })
    .limit(12)
  if (coach) {
    waitingQ = waitingQ.eq('clients.coach_id', coach)
    recentQ = recentQ.eq('clients.coach_id', coach)
  }
  const [[{ isOwner }, coaches], { data: waiting }, { data: recent }] = await Promise.all([people, waitingQ, recentQ])

  return (
    <Page label="Review queue" title="Check-ins." actions={isOwner ? <CoachFilter base="/portal/admin/checkins" coaches={coaches} current={coach} /> : undefined}>
      <Panel title={`${waiting?.length ?? 0} waiting for review`} flush>
        {!waiting?.length ? (
          <Empty>Nothing is waiting.</Empty>
        ) : (
          <div className="blp-rows">
            {waiting.map((c) => (
              <Link key={c.id} href={`/portal/admin/clients/${c.client_id}/checkins#c-${c.id}`} className="blp-row grid-cols-[minmax(0,1fr)_auto]">
                <span className="blp-strong truncate">{c.clients.full_name}</span>
                <Status tone="warn">Review</Status>
                <span className="blp-dim col-span-2">
                  Week of {day(c.week_start)} · submitted {moment(c.submitted_at, true)}
                </span>
              </Link>
            ))}
          </div>
        )}
      </Panel>

      <Panel title="Recently reviewed" flush>
        {!recent?.length ? (
          <Empty>No reviewed check-ins yet.</Empty>
        ) : (
          <div className="blp-rows">
            {recent.map((c) => (
              <Link key={c.id} href={`/portal/admin/clients/${c.client_id}/checkins#c-${c.id}`} className="blp-row grid-cols-[minmax(0,1fr)_auto]">
                <span className="blp-strong truncate">{c.clients.full_name}</span>
                <Status tone="live">Reviewed</Status>
                <span className="blp-dim col-span-2">
                  Week of {day(c.week_start)} · reviewed {moment(c.reviewed_at, true)}
                </span>
              </Link>
            ))}
          </div>
        )}
      </Panel>
    </Page>
  )
}
