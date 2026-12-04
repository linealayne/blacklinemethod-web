import { getDb, requireStaff } from '@/lib/portal/auth'
import { firstCharge } from '@/lib/portal/billing'
import { day, money, moment, planSummary, PLAN_TYPE_LABEL } from '@/lib/portal/format'
import { savePlan } from '@/lib/portal/actions/clients'
import { cancelSubscription, changePrice, endPlan, reopenPlan, requestPayment, setSessionsRemaining, withdrawPayment } from '@/lib/portal/actions/billing'
import { stripeConfigured, stripeMode } from '@/lib/stripe/server'
import { ActionForm, ConfirmSubmit, Submit } from '@/components/portal/forms'
import { PaymentRows } from '@/components/portal/PaymentRows'
import { PlanFields } from '@/components/portal/PlanFields'
import { Facts, Panel, Status, TextField } from '@/components/portal/ui'

const PLAN_STATUS: Record<string, { label: string; tone: 'live' | 'warn' | 'rest' }> = {
  draft: { label: 'Not started', tone: 'rest' },
  pending: { label: 'Waiting for payment', tone: 'warn' },
  active: { label: 'Active', tone: 'live' },
  past_due: { label: 'Payment failed', tone: 'warn' },
  canceled: { label: 'Canceled', tone: 'rest' },
  ended: { label: 'Ended', tone: 'rest' },
}

/** When the first charge of a subscription will land, in words. */
function firstChargeText(date: string | null) {
  const start = firstCharge(date)
  if (start.mode === 'now') return 'The day they add their card.'
  return `${day(date)}. They add their card now and nothing is charged until then.`
}

export default async function ClientBilling({ params, searchParams }: { params: { id: string }; searchParams: { notice?: string } }) {
  const supabase = getDb()
  const [, { data: plans }, { data: payments }] = await Promise.all([
    requireStaff(),
    supabase.from('plans').select('*').eq('client_id', params.id).order('created_at', { ascending: false }),
    supabase.from('payments').select('id, description, amount_cents, currency, status, failure_reason, paid_at, created_at, hosted_invoice_url, receipt_url, kind').eq('client_id', params.id).order('created_at', { ascending: false }).limit(60),
  ])
  const current = (plans ?? []).find((p) => ['draft', 'pending', 'active', 'past_due'].includes(p.status))
  const past = (plans ?? []).filter((p) => p.id !== current?.id)
  const state = current ? PLAN_STATUS[current.status] : null
  const badge = state ? <Status tone={state.tone}>{state.label}</Status> : undefined
  const waiting = (payments ?? []).filter((p) => p.status === 'pending' && p.kind === 'one_time')
  const history = (payments ?? []).filter((p) => p.status !== 'pending')
  const connected = stripeConfigured()
  const subscription = current?.type === 'monthly_subscription'
  const running = current && ['active', 'past_due'].includes(current.status)

  return (
    <>
      {searchParams.notice === 'plan' && (
        <p className="blp-help" data-tone="error" role="alert">
          The client was added, but the plan could not be saved. Set it below.
        </p>
      )}

      {!connected ? (
        <Panel title="Stripe is not connected">
          <p className="blp-text">You can set plans now. Clients cannot pay until the Stripe keys are added to the site’s environment.</p>
        </Panel>
      ) : stripeMode() === 'test' ? (
        <p className="blp-dim">
          <Status tone="warn">Test mode</Status>
          <span className="ml-3">No real card is charged. Use Stripe’s test cards.</span>
        </p>
      ) : null}

      {!current || current.status === 'draft' ? (
        <Panel title="Plan" action={badge}>
          <ActionForm action={savePlan}>
            <input type="hidden" name="client_id" value={params.id} />
            <PlanFields plan={current} />
            <Submit pending="Saving">Save plan</Submit>
          </ActionForm>
          <p className="blp-dim mt-2 max-w-[44rem]">
            The amount saved here is the only price this client can be charged.{' '}
            {current?.type === 'per_session'
              ? 'Nothing is charged up front. Request a payment below whenever sessions are due.'
              : current
                ? 'They pay at the payment step of onboarding, or from their Billing page if they are already set up.'
                : ''}
            {current && subscription && current.amount_cents ? ` First charge: ${firstChargeText(current.first_charge_date)}` : ''}
          </p>
        </Panel>
      ) : (
        <Panel title="Plan" action={badge} flush>
          <Facts
            items={[
              { label: 'Plan', value: PLAN_TYPE_LABEL[current.type] },
              { label: 'Price', value: planSummary(current) },
              ...(current.status === 'pending' && subscription ? [{ label: 'First charge', value: firstChargeText(current.first_charge_date) }] : []),
              ...(running && current.current_period_end ? [{ label: current.cancel_at_period_end ? 'Ends on' : 'Next charge', value: moment(current.current_period_end) }] : []),
              ...(current.type === 'session_pack' ? [{ label: 'Sessions left', value: `${current.sessions_remaining ?? 0} of ${current.sessions_included ?? 0}` }] : []),
              ...(current.status === 'past_due' ? [{ label: 'Attention', value: 'The last charge failed. Stripe retries the card and emails the client. They can update their card from their Billing page.' }] : []),
            ]}
          />
        </Panel>
      )}

      {current?.status === 'pending' && (
        <Panel title="Waiting for the first payment">
          <ActionForm action={reopenPlan}>
            <input type="hidden" name="plan_id" value={current.id} />
            <p className="blp-dim mb-4 max-w-[44rem]">The client has opened checkout but has not finished. To change the plan, reopen it as a draft. Any checkout page they have open stops working.</p>
            <Submit variant="ghost" size="sm" pending="Reopening">
              Reopen as a draft
            </Submit>
          </ActionForm>
        </Panel>
      )}

      {running && subscription && (
        <div className="grid items-start gap-8 lg:grid-cols-2">
          <Panel title="Change the price">
            <ActionForm action={changePrice}>
              <input type="hidden" name="plan_id" value={current.id} />
              <TextField label="New amount (USD)" name="amount" inputMode="decimal" required placeholder={current.amount_cents ? String(current.amount_cents / 100) : '315'} help="Takes effect at the next renewal. Nothing is charged or credited today." />
              <Submit variant="ghost" size="sm" pending="Saving">
                Change price
              </Submit>
            </ActionForm>
          </Panel>
          <Panel title={current.cancel_at_period_end ? 'Set to end' : 'End the subscription'}>
            {current.cancel_at_period_end ? (
              <ActionForm action={cancelSubscription}>
                <input type="hidden" name="plan_id" value={current.id} />
                <input type="hidden" name="when" value="undo" />
                <p className="blp-dim mb-4">It ends on {moment(current.current_period_end)} and will not renew.</p>
                <Submit variant="ghost" size="sm" pending="Saving">
                  Keep it renewing
                </Submit>
              </ActionForm>
            ) : (
              <ActionForm action={cancelSubscription}>
                <input type="hidden" name="plan_id" value={current.id} />
                <p className="blp-dim mb-4">At the end of the period, the client keeps what they paid for and is not charged again. Ending it today stops it at once, with no refund.</p>
                <div className="flex flex-wrap gap-3">
                  <Submit name="when" value="period_end" variant="ghost" size="sm" pending="Saving">
                    End at the period’s end
                  </Submit>
                  <ConfirmSubmit name="when" value="now" confirm="Press again to end today" pending="Ending">
                    End today
                  </ConfirmSubmit>
                </div>
              </ActionForm>
            )}
          </Panel>
        </div>
      )}

      {current && !subscription && (
        <div className="grid items-start gap-8 lg:grid-cols-2">
          <Panel title="Request a payment">
            <ActionForm action={requestPayment} resetOnOk>
              <input type="hidden" name="plan_id" value={current.id} />
              {current.type === 'per_session' ? (
                <TextField label="Number of sessions" name="sessions" inputMode="numeric" defaultValue="1" required help={current.amount_cents ? `${money(current.amount_cents, current.currency)} each, from the plan.` : 'Set the amount on the plan first.'} />
              ) : (
                <p className="blp-dim mb-4">Requests {current.amount_cents ? money(current.amount_cents, current.currency) : 'the pack price'} for another pack of {current.sessions_included ?? 0} sessions. The sessions are added when it is paid.</p>
              )}
              <Submit variant="ghost" size="sm" pending="Requesting" disabled={!current.amount_cents}>
                Request payment
              </Submit>
            </ActionForm>
            <p className="blp-dim">The client is emailed that a payment is waiting and pays it from their Billing page.</p>
          </Panel>
          <Panel title={current.type === 'session_pack' ? 'Sessions' : 'End this plan'}>
            {current.type === 'session_pack' && current.status === 'active' && (
              <ActionForm action={setSessionsRemaining}>
                <input type="hidden" name="plan_id" value={current.id} />
                <TextField label="Sessions left" name="sessions_remaining" inputMode="numeric" defaultValue={current.sessions_remaining ?? 0} required help="Lower this as sessions are used." />
                <Submit variant="ghost" size="sm" pending="Saving">
                  Save
                </Submit>
              </ActionForm>
            )}
            {current.status !== 'pending' && (
              <ActionForm action={endPlan}>
                <input type="hidden" name="plan_id" value={current.id} />
                <p className="blp-dim mb-4">Ending the plan lets you set a different one. Payments already made stay on the record.</p>
                <ConfirmSubmit confirm="Press again to end" pending="Ending">End plan</ConfirmSubmit>
              </ActionForm>
            )}
          </Panel>
        </div>
      )}

      {waiting.length > 0 && (
        <Panel title="Waiting to be paid" flush>
          <div className="blp-rows">
            {waiting.map((p) => (
              <div key={p.id} className="blp-row grid-cols-[minmax(0,1fr)_auto] items-center">
                <div className="min-w-0">
                  <p className="blp-strong tabular-nums">{money(p.amount_cents, p.currency)}</p>
                  <p className="blp-dim break-words">
                    {p.description ?? 'Payment'} · requested {moment(p.created_at)}
                  </p>
                </div>
                <form action={withdrawPayment}>
                  <input type="hidden" name="payment_id" value={p.id} />
                  <ConfirmSubmit confirm="Press again" pending="Withdrawing">Withdraw</ConfirmSubmit>
                </form>
              </div>
            ))}
          </div>
        </Panel>
      )}

      <Panel title="Payments" flush>
        <PaymentRows payments={history} />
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
