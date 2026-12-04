import { requireStaff } from '@/lib/portal/auth'
import { day, planSummary, PLAN_TYPE_LABEL } from '@/lib/portal/format'
import { savePlan } from '@/lib/portal/actions/clients'
import { ActionForm, Submit } from '@/components/portal/forms'
import { PaymentRows } from '@/components/portal/PaymentRows'
import { PlanFields } from '@/components/portal/PlanFields'
import { Facts, Panel, Status } from '@/components/portal/ui'

const PLAN_STATUS: Record<string, { label: string; tone: 'live' | 'warn' | 'rest' }> = {
  draft: { label: 'Not started', tone: 'rest' },
  pending: { label: 'Waiting for payment', tone: 'warn' },
  active: { label: 'Active', tone: 'live' },
  past_due: { label: 'Payment failed', tone: 'warn' },
  canceled: { label: 'Canceled', tone: 'rest' },
  ended: { label: 'Ended', tone: 'rest' },
}

export default async function ClientBilling({ params, searchParams }: { params: { id: string }; searchParams: { notice?: string } }) {
  const { supabase } = await requireStaff()
  const [{ data: plans }, { data: payments }] = await Promise.all([
    supabase.from('plans').select('*').eq('client_id', params.id).order('created_at', { ascending: false }),
    supabase.from('payments').select('id, description, amount_cents, currency, status, failure_reason, paid_at, created_at, hosted_invoice_url, receipt_url').eq('client_id', params.id).order('created_at', { ascending: false }).limit(60),
  ])
  const current = (plans ?? []).find((p) => ['draft', 'pending', 'active', 'past_due'].includes(p.status))
  const past = (plans ?? []).filter((p) => p.id !== current?.id)
  const state = current ? PLAN_STATUS[current.status] : null

  return (
    <>
      {searchParams.notice === 'plan' && <p className="blp-help" data-tone="error" role="alert">The client was added, but the plan could not be saved. Set it below.</p>}

      {!current || current.status === 'draft' ? (
        <Panel title="Plan" action={state ? <Status tone={state.tone}>{state.label}</Status> : undefined}>
          <ActionForm action={savePlan}>
            <input type="hidden" name="client_id" value={params.id} />
            <PlanFields plan={current} />
            <Submit pending="Saving">Save plan</Submit>
          </ActionForm>
          <p className="blp-dim mt-2">The amount saved here is the only price the client can be charged. Nothing is charged until billing starts.</p>
        </Panel>
      ) : (
        <Panel title="Plan" action={state ? <Status tone={state.tone}>{state.label}</Status> : undefined} flush>
          <Facts
            items={[
              { label: 'Plan', value: PLAN_TYPE_LABEL[current.type] },
              { label: 'Price', value: planSummary(current) },
              ...(current.first_charge_date ? [{ label: 'First charge', value: day(current.first_charge_date) }] : []),
              ...(current.current_period_end ? [{ label: current.cancel_at_period_end ? 'Ends on' : 'Next charge', value: day(current.current_period_end) }] : []),
              ...(current.type === 'session_pack' ? [{ label: 'Sessions left', value: `${current.sessions_remaining ?? 0} of ${current.sessions_included ?? 0}` }] : []),
            ]}
          />
        </Panel>
      )}

      <Panel title="Payments" flush>
        <PaymentRows payments={payments ?? []} />
      </Panel>

      {past.length > 0 && (
        <Panel title="Earlier plans" flush>
          <div className="blp-rows">
            {past.map((p) => (
              <div key={p.id} className="blp-row grid-cols-[minmax(0,1fr)_auto]">
                <span className="blp-strong">{planSummary(p)}</span>
                <Status tone={PLAN_STATUS[p.status]?.tone ?? 'rest'}>{PLAN_STATUS[p.status]?.label ?? p.status}</Status>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </>
  )
}
