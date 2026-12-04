import type { Metadata } from 'next'
import Link from 'next/link'
import { requireStaff } from '@/lib/portal/auth'
import { coachList, pickCoach } from '@/lib/portal/admin-data'
import { day, moment } from '@/lib/portal/format'
import { CoachFilter } from '@/components/portal/CoachFilter'
import { Empty, Page, Panel, Status } from '@/components/portal/ui'

export const metadata: Metadata = { title: 'Check-ins' }

export default async function CheckinQueue({ searchParams }: { searchParams: { coach?: string } }) {
  const { supabase, isOwner } = await requireStaff()
  const coaches = await coachList(supabase)
  const coach = pickCoach(isOwner, coaches, searchParams.coach)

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
  const [{ data: waiting }, { data: recent }] = await Promise.all([waitingQ, recentQ])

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
