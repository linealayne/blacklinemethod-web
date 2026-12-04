import type { Metadata } from 'next'
import { PortalLink as Link } from '@/components/portal/PortalLink'
import { getDb, requireStaff } from '@/lib/portal/auth'
import { coachList, pickCoach } from '@/lib/portal/admin-data'
import { planSummary, STATUS_LABEL } from '@/lib/portal/format'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FilterForm } from '@/components/portal/FilterForm'
import { CoachFilter } from '@/components/portal/CoachFilter'
import { ClientStatus, Empty, Page, Panel } from '@/components/portal/ui'

export const metadata: Metadata = { title: 'Clients' }

const STATUSES = ['lead', 'onboarding', 'active', 'paused', 'ended']

export default async function ClientsPage({ searchParams }: { searchParams: { q?: string; status?: string; coach?: string } }) {
  const supabase = getDb()
  const people = Promise.all([requireStaff(), coachList(supabase)])
  // Only the owner's filter has to wait for who is asking; every other query
  // below goes out beside that check, and row level security limits it.
  const coach = searchParams.coach ? await people.then(([staff, list]) => pickCoach(staff.isOwner, list, searchParams.coach)) : null
  const status = STATUSES.includes(searchParams.status ?? '') ? searchParams.status! : ''
  // Characters with meaning in a filter expression are dropped from the search.
  const q = (searchParams.q ?? '').replace(/[%,()*\\"']/g, ' ').trim().slice(0, 80)

  let query = supabase
    .from('clients')
    .select('id, full_name, email, status, coach_id, invited_at, profile_id, plans(type, amount_cents, billing_interval, sessions_included, currency, status)')
    .order('full_name')
  if (status) query = query.eq('status', status)
  if (coach) query = query.eq('coach_id', coach)
  if (q) query = query.or(`full_name.ilike.%${q}%,email.ilike.%${q}%`)
  const [[{ isOwner }, coaches], { data: clients }] = await Promise.all([people, query])

  const coachName = (id: string | null) => coaches.find((c) => c.id === id)?.display_name ?? 'Unassigned'
  const exportQuery = new URLSearchParams()
  if (status) exportQuery.set('status', status)
  if (coach) exportQuery.set('coach', coach)
  if (q) exportQuery.set('q', q)

  return (
    <Page
      label="Clients"
      title="Clients."
      actions={
        <>
          <Button asChild variant="ghost" size="sm">
            <a href={`/portal/admin/clients/export?${exportQuery}`}>Export CSV</a>
          </Button>
          <Button asChild size="sm">
            <Link href="/portal/admin/clients/new">Add client</Link>
          </Button>
        </>
      }
    >
      <FilterForm action="/portal/admin/clients" className="grid items-end gap-x-6 gap-y-4 sm:grid-cols-[minmax(0,1fr)_14rem_auto]">
        {coach && <input type="hidden" name="coach" value={coach} />}
        <div>
          <label htmlFor="q" className="bl-label mb-1 block">
            Search
          </label>
          <Input id="q" name="q" type="search" placeholder="Name or email" defaultValue={q} />
        </div>
        <div>
          <label htmlFor="status" className="bl-label mb-1 block">
            Status
          </label>
          <select id="status" name="status" defaultValue={status} className="blp-select">
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" variant="ghost">
          Apply
        </Button>
      </FilterForm>

      {isOwner && <CoachFilter base="/portal/admin/clients" coaches={coaches} current={coach} params={{ q, status }} />}

      <Panel title={`${clients?.length ?? 0} client${clients?.length === 1 ? '' : 's'}`} flush>
        {!clients?.length ? (
          <Empty action={<Link href="/portal/admin/clients" className="bl-label text-offwhite">Clear the filters</Link>}>No clients match.</Empty>
        ) : (
          <div className="blp-rows">
            {clients.map((client) => {
              const plan = client.plans.find((p) => ['draft', 'pending', 'active', 'past_due'].includes(p.status))
              return (
                <Link
                  key={client.id}
                  href={`/portal/admin/clients/${client.id}`}
                  className={['blp-row grid-cols-[minmax(0,1fr)_auto]', isOwner ? 'md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_8rem_9rem]' : 'md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_9rem]'].join(' ')}
                >
                  <span className="min-w-0">
                    <span className="blp-strong block truncate">{client.full_name}</span>
                    <span className="blp-dim block truncate">{client.email ?? 'No email yet'}</span>
                  </span>
                  <span className="order-3 col-span-2 md:order-none md:col-span-1">
                    <span className="blp-text block">{planSummary(plan)}</span>
                    <span className="blp-dim block">{plan ? (plan.status === 'draft' ? 'Not in billing yet' : plan.status.replace('_', ' ')) : ' '}</span>
                  </span>
                  {isOwner && <span className="blp-dim order-4 md:order-none">{coachName(client.coach_id)}</span>}
                  <span className="justify-self-end md:justify-self-start">
                    <ClientStatus status={client.status} />
                  </span>
                </Link>
              )
            })}
          </div>
        )}
      </Panel>
    </Page>
  )
}
