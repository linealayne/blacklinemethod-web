import type { Metadata } from 'next'
import { requireClient } from '@/lib/portal/auth'
import { checkinDue } from '@/lib/portal/checkin-due'
import { day, moment, num, weekStart } from '@/lib/portal/format'
import { goalProgress } from '@/lib/portal/goals'
import { Button } from '@/components/ui/button'
import { PortalLink as Link } from '@/components/portal/PortalLink'
import { Empty, Page, Panel, Progress, Status, TextLink } from '@/components/portal/ui'

export const metadata: Metadata = { title: 'Home' }

/** The address of the Glide app. Set NEXT_PUBLIC_GLIDE_URL to show the button. */
const GLIDE_URL = process.env.NEXT_PUBLIC_GLIDE_URL ?? ''

export default async function ClientHome() {
  const { client, supabase } = await requireClient()
  const [{ data: goals }, { data: checkins }, { data: waiting }, { data: plan }] = await Promise.all([
    supabase.from('goals').select('*').eq('client_id', client.id).eq('status', 'active').order('due_date', { ascending: true, nullsFirst: false }),
    supabase.from('checkins').select('id, week_start, coach_reply, replied_at').eq('client_id', client.id).order('week_start', { ascending: false }).limit(12),
    supabase.from('payments').select('id').eq('client_id', client.id).eq('status', 'pending').eq('kind', 'one_time').limit(1),
    supabase.from('plans').select('status').eq('client_id', client.id).in('status', ['draft', 'pending', 'past_due']).maybeSingle(),
  ])
  const thisWeek = (checkins ?? []).some((c) => c.week_start === weekStart())
  const due = checkinDue(client.checkin_day ?? 0, thisWeek)
  const reply = (checkins ?? []).filter((c) => c.coach_reply).sort((a, b) => (b.replied_at ?? '').localeCompare(a.replied_at ?? ''))[0]
  const billing = waiting?.length ? 'A payment is waiting for you.' : plan?.status === 'past_due' ? 'Your last payment did not go through.' : null
  const first = client.full_name.split(/\s+/)[0]

  return (
    <Page label="Your portal" title={`${first}.`}>
      {billing && (
        <Panel title="Billing">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="blp-text text-tan">{billing}</p>
            <TextLink href="/portal/billing">Open billing</TextLink>
          </div>
        </Panel>
      )}

      <div className="grid gap-8 lg:grid-cols-2">
        <Panel title="Your coach">
          <p className="blp-figure text-[1.6rem]">{client.coach_name ?? 'Blackline'}</p>
          <p className="blp-dim mt-2">Your coach sees what you send here and replies to each check-in.</p>
          {GLIDE_URL && (
            <Button asChild variant="ghost" className="mt-5">
              <a href={GLIDE_URL} target="_blank" rel="noopener noreferrer">
                Open Glide
              </a>
            </Button>
          )}
        </Panel>

        <Panel title="Weekly check-in" action={<Status tone={due.state === 'done' ? 'live' : due.state === 'upcoming' ? 'rest' : 'warn'}>{due.state === 'done' ? 'Sent' : due.state === 'upcoming' ? 'Upcoming' : 'Due'}</Status>}>
          <p className="blp-text">{due.text}</p>
          <Button asChild className="mt-5">
            <Link href="/portal/checkin">{thisWeek ? 'View check-in' : 'Start check-in'}</Link>
          </Button>
        </Panel>
      </div>

      <Panel title="Latest from your coach" action={reply ? <TextLink href="/portal/checkin">All check-ins</TextLink> : undefined}>
        {reply ? (
          <>
            <p className="bl-label mb-2">
              Week of {day(reply.week_start)} · replied {moment(reply.replied_at)}
            </p>
            <p className="blp-text whitespace-pre-wrap break-words">{reply.coach_reply}</p>
          </>
        ) : (
          <p className="blp-dim">Your coach’s reply to your check-in appears here.</p>
        )}
      </Panel>

      <Panel title="Active goals" action={<TextLink href="/portal/plan">My plan</TextLink>} flush>
        {!goals?.length ? (
          <Empty>No goals set yet. Your coach adds them as your plan takes shape.</Empty>
        ) : (
          <div className="blp-rows">
            {goals.map((goal) => {
              const pct = goalProgress(goal)
              return (
                <div key={goal.id} className="blp-row grid-cols-1">
                  <p className="blp-strong break-words">{goal.title}</p>
                  <p className="blp-dim">
                    {goal.target_value !== null ? `${num(goal.current_value) || 'No reading yet'} of ${num(goal.target_value)} ${goal.unit ?? ''}` : goal.description ?? ''}
                    {goal.due_date ? ` · by ${day(goal.due_date)}` : ''}
                  </p>
                  {pct !== null && (
                    <div className="mt-2 flex items-center gap-4">
                      <div className="min-w-0 flex-1">
                        <Progress value={pct} label={`${goal.title}: ${pct}% of the way`} />
                      </div>
                      <span className="bl-label w-10 flex-none text-right tabular-nums">{pct}%</span>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Panel>
    </Page>
  )
}
