import type { Metadata } from 'next'
import { PortalLink as Link } from '@/components/portal/PortalLink'
import { getDb, requireStaff } from '@/lib/portal/auth'
import { coachList, monthlyCents, pickCoach } from '@/lib/portal/admin-data'
import { addDays, day, moment, money, monthStartISO, today } from '@/lib/portal/format'
import { CoachFilter } from '@/components/portal/CoachFilter'
import { Empty, Page, Panel, Stat, Status } from '@/components/portal/ui'

export const metadata: Metadata = { title: 'Dashboard' }

/**
 * Every figure here is read with the viewer's own session, so the database
 * has already limited it to their clients and their revenue. The owner's
 * coach filter only narrows what the owner may already see.
 */
export default async function Dashboard({ searchParams }: { searchParams: { coach?: string } }) {
  const supabase = getDb()
  const people = Promise.all([requireStaff(), coachList(supabase)])
  // Only the owner's filter has to wait for who is asking; every other query
  // below goes out beside that check, and row level security limits it.
  const coach = searchParams.coach ? await people.then(([staff, list]) => pickCoach(staff.isOwner, list, searchParams.coach)) : null

  const thisMonth = monthStartISO(0)
  const lastMonth = monthStartISO(-1)
  const soon = new Date(Date.now() + 14 * 86400_000).toISOString()

  let clientsQ = supabase.from('clients').select('id, full_name, status, coach_id')
  let plansQ = supabase
    .from('plans')
    .select('id, client_id, type, amount_cents, billing_interval, status, current_period_end, cancel_at_period_end, clients!inner(full_name, coach_id)')
    .in('status', ['active', 'past_due'])
  let paymentsQ = supabase
    .from('payments')
    .select('id, client_id, coach_id, amount_cents, status, paid_at, created_at, failure_reason, clients!inner(full_name)')
    .gte('created_at', lastMonth)
    .order('created_at', { ascending: false })
  let checkinsQ = supabase
    .from('checkins')
    .select('id, client_id, week_start, submitted_at, clients!inner(full_name, coach_id)')
    .is('reviewed_at', null)
    .order('submitted_at', { ascending: true })
  if (coach) {
    clientsQ = clientsQ.eq('coach_id', coach)
    plansQ = plansQ.eq('clients.coach_id', coach)
    paymentsQ = paymentsQ.eq('coach_id', coach)
    checkinsQ = checkinsQ.eq('clients.coach_id', coach)
  }
  const [[{ isOwner }, coaches], { data: clients }, { data: plans }, { data: payments }, { data: checkins }] = await Promise.all([people, clientsQ, plansQ, paymentsQ, checkinsQ])

  const active = (clients ?? []).filter((c) => c.status === 'active')
  const subs = (plans ?? []).filter((p) => p.type === 'monthly_subscription')
  const mrr = subs.reduce((sum, p) => sum + monthlyCents(p), 0)
  const paid = (payments ?? []).filter((p) => p.status === 'paid' && p.paid_at)
  const collectedThis = paid.filter((p) => p.paid_at! >= thisMonth).reduce((s, p) => s + p.amount_cents, 0)
  const collectedLast = paid.filter((p) => p.paid_at! >= lastMonth && p.paid_at! < thisMonth).reduce((s, p) => s + p.amount_cents, 0)
  const failed = (payments ?? []).filter((p) => p.status === 'failed')
  const pastDue = (plans ?? []).filter((p) => p.status === 'past_due')
  const renewals = subs
    .filter((p) => p.status === 'active' && p.current_period_end && p.current_period_end <= soon && !p.cancel_at_period_end)
    .sort((a, b) => a.current_period_end!.localeCompare(b.current_period_end!))
  const waiting = checkins ?? []

  // Per-coach totals: computed and rendered for the owner only.
  const perCoach = isOwner
    ? coaches.map((c) => ({
        ...c,
        active: (clients ?? []).filter((x) => x.coach_id === c.id && x.status === 'active').length,
        mrr: subs.filter((p) => p.clients.coach_id === c.id).reduce((s, p) => s + monthlyCents(p), 0),
        collected: paid.filter((p) => p.coach_id === c.id && p.paid_at! >= thisMonth).reduce((s, p) => s + p.amount_cents, 0),
        last: paid.filter((p) => p.coach_id === c.id && p.paid_at! >= lastMonth && p.paid_at! < thisMonth).reduce((s, p) => s + p.amount_cents, 0),
      }))
    : []

  return (
    <Page label={day(today(), { weekday: 'long' })} title="Dashboard." actions={isOwner ? <CoachFilter base="/portal/admin" coaches={coaches} current={coach} /> : undefined}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Stat label="Active clients" value={active.length} sub={`${(clients ?? []).length} in total`} />
        <Stat label="Monthly recurring" value={money(mrr)} sub={`${subs.length} subscription${subs.length === 1 ? '' : 's'}`} />
        <Stat label="Collected this month" value={money(collectedThis)} />
        <Stat label="Collected last month" value={money(collectedLast)} />
        <Stat label="Failed payments" value={failed.length + pastDue.length} tone={failed.length + pastDue.length ? 'warn' : undefined} sub={failed.length + pastDue.length ? 'Needs attention' : 'None'} />
        <Stat label="Check-ins to review" value={waiting.length} tone={waiting.length ? 'warn' : undefined} sub={waiting.length ? 'Waiting' : 'All reviewed'} />
      </div>

      {isOwner && !coach && perCoach.length > 0 && (
        <Panel title="By coach" flush>
          <div className="blp-scroll">
            <table className="w-full min-w-[560px] text-left">
              <thead>
                <tr className="border-b border-hairline">
                  {['Coach', 'Active clients', 'Monthly recurring', 'Collected this month', 'Last month'].map((h) => (
                    <th key={h} scope="col" className="bl-label px-5 py-3 font-medium md:px-6">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="blp-text">
                {perCoach.map((c) => (
                  <tr key={c.id} className="border-b border-hairline">
                    <th scope="row" className="px-5 py-3.5 font-normal text-offwhite md:px-6">
                      <Link href={`/portal/admin?coach=${c.id}`} className="bl-underline">
                        {c.display_name}
                      </Link>
                    </th>
                    <td className="px-5 py-3.5 tabular-nums md:px-6">{c.active}</td>
                    <td className="px-5 py-3.5 tabular-nums md:px-6">{money(c.mrr)}</td>
                    <td className="px-5 py-3.5 tabular-nums md:px-6">{money(c.collected)}</td>
                    <td className="px-5 py-3.5 tabular-nums md:px-6">{money(c.last)}</td>
                  </tr>
                ))}
                <tr>
                  <th scope="row" className="px-5 py-3.5 font-normal text-tan md:px-6">
                    Combined
                  </th>
                  <td className="px-5 py-3.5 tabular-nums text-offwhite md:px-6">{active.length}</td>
                  <td className="px-5 py-3.5 tabular-nums text-offwhite md:px-6">{money(mrr)}</td>
                  <td className="px-5 py-3.5 tabular-nums text-offwhite md:px-6">{money(collectedThis)}</td>
                  <td className="px-5 py-3.5 tabular-nums text-offwhite md:px-6">{money(collectedLast)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <div className="grid items-start gap-8 lg:grid-cols-2">
        <Panel title="Check-ins waiting for review" flush>
          {waiting.length === 0 ? (
            <Empty>Nothing is waiting. New check-ins appear here as clients submit them.</Empty>
          ) : (
            <div className="blp-rows">
              {waiting.slice(0, 8).map((c) => (
                <Link key={c.id} href={`/portal/admin/clients/${c.client_id}/checkins#c-${c.id}`} className="blp-row grid-cols-[minmax(0,1fr)_auto]">
                  <span className="blp-strong truncate">{c.clients.full_name}</span>
                  <span className="blp-dim whitespace-nowrap">Week of {day(c.week_start, { year: undefined })}</span>
                  <span className="blp-dim col-span-2">Submitted {moment(c.submitted_at, true)}</span>
                </Link>
              ))}
            </div>
          )}
        </Panel>

        <Panel title="Failed payments" flush>
          {failed.length + pastDue.length === 0 ? (
            <Empty>No failed payments.</Empty>
          ) : (
            <div className="blp-rows">
              {pastDue.map((p) => (
                <Link key={p.id} href={`/portal/admin/clients/${p.client_id}/billing`} className="blp-row grid-cols-[minmax(0,1fr)_auto]">
                  <span className="blp-strong truncate">{p.clients.full_name}</span>
                  <Status tone="warn">Past due</Status>
                  <span className="blp-dim col-span-2">Subscription payment failed. Stripe is retrying and has emailed the client.</span>
                </Link>
              ))}
              {failed.slice(0, 8).map((p) => (
                <Link key={p.id} href={`/portal/admin/clients/${p.client_id}/billing`} className="blp-row grid-cols-[minmax(0,1fr)_auto]">
                  <span className="blp-strong truncate">{p.clients.full_name}</span>
                  <span className="blp-text tabular-nums">{money(p.amount_cents)}</span>
                  <span className="blp-dim col-span-2">
                    Failed {moment(p.created_at)}
                    {p.failure_reason ? `. ${p.failure_reason}` : ''}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </Panel>

        <Panel title="Renewals in the next 14 days" flush>
          {renewals.length === 0 ? (
            <Empty>No renewals in the next two weeks.</Empty>
          ) : (
            <div className="blp-rows">
              {renewals.map((p) => (
                <Link key={p.id} href={`/portal/admin/clients/${p.client_id}/billing`} className="blp-row grid-cols-[minmax(0,1fr)_auto]">
                  <span className="blp-strong truncate">{p.clients.full_name}</span>
                  <span className="blp-text tabular-nums">{money(p.amount_cents)}</span>
                  <span className="blp-dim col-span-2">Renews {moment(p.current_period_end)}</span>
                </Link>
              ))}
            </div>
          )}
        </Panel>

        <Panel title="Recent payments" flush>
          {paid.length === 0 ? (
            <Empty>No payments yet. They appear here once billing is live.</Empty>
          ) : (
            <div className="blp-rows">
              {paid.slice(0, 8).map((p) => (
                <Link key={p.id} href={`/portal/admin/clients/${p.client_id}/billing`} className="blp-row grid-cols-[minmax(0,1fr)_auto]">
                  <span className="blp-strong truncate">{p.clients.full_name}</span>
                  <span className="blp-text tabular-nums">{money(p.amount_cents)}</span>
                  <span className="blp-dim col-span-2">Paid {moment(p.paid_at)}</span>
                </Link>
              ))}
            </div>
          )}
        </Panel>
      </div>
      <p className="blp-dim">Figures use Central time. As of {moment(new Date().toISOString(), true)}. Next two weeks run to {day(addDays(today(), 14))}.</p>
    </Page>
  )
}
