import type { Metadata } from 'next'
import { requireClient } from '@/lib/portal/auth'
import { firstCharge, settleReturn } from '@/lib/portal/billing'
import { day, money, moment, planSummary } from '@/lib/portal/format'
import { manageBilling, payRequest, startPlanPayment } from '@/lib/portal/actions/client'
import { stripeConfigured } from '@/lib/stripe/server'
import { ActionForm, Submit } from '@/components/portal/forms'
import { PaymentRows } from '@/components/portal/PaymentRows'
import { Facts, Page, Panel, Status } from '@/components/portal/ui'

export const metadata: Metadata = { title: 'Billing' }

const PLAN_STATUS: Record<string, { label: string; tone: 'live' | 'warn' | 'rest' }> = {
  draft: { label: 'Not started', tone: 'rest' },
  pending: { label: 'Waiting for payment', tone: 'warn' },
  active: { label: 'Active', tone: 'live' },
  past_due: { label: 'Payment failed', tone: 'warn' },
}

export default async function ClientBilling({ searchParams }: { searchParams: { paid?: string } }) {
  const { client, supabase } = await requireClient()
  if (searchParams.paid === '1') await settleReturn(client.id)

  const [{ data: plan }, { data: payments }] = await Promise.all([
    supabase.from('plans').select('*').eq('client_id', client.id).in('status', ['draft', 'pending', 'active', 'past_due']).maybeSingle(),
    supabase.from('payments').select('id, description, amount_cents, currency, status, failure_reason, paid_at, created_at, hosted_invoice_url, receipt_url, kind').eq('client_id', client.id).order('created_at', { ascending: false }).limit(60),
  ])
  const waiting = (payments ?? []).filter((p) => p.status === 'pending' && p.kind === 'one_time')
  const history = (payments ?? []).filter((p) => p.status !== 'pending')
  const failed = history.find((p) => p.status === 'failed')
  const state = plan ? PLAN_STATUS[plan.status] : null
  const connected = stripeConfigured()
  const subscription = plan?.type === 'monthly_subscription'
  // A session pack that already has a payment waiting is paid from that row below.
  const toStart = plan && ['draft', 'pending'].includes(plan.status) && (plan.amount_cents ?? 0) > 0 && plan.type !== 'per_session' && !(plan.type === 'session_pack' && waiting.length > 0)
  const start = plan && subscription ? firstCharge(plan.first_charge_date) : { mode: 'now' as const }
  const stillConfirming = searchParams.paid === '1' && (plan?.status === 'pending' || waiting.length > 0)

  return (
    <Page label="Billing" title="Billing." narrow>
      {stillConfirming && (
        <p className="blp-help" role="status">
          Your payment is being confirmed. This usually takes a few seconds.{' '}
          <a href="/portal/billing?paid=1" className="text-offwhite underline underline-offset-4">
            Check again
          </a>
        </p>
      )}
      {searchParams.paid === '0' && (
        <p className="blp-help" role="status">
          Checkout was closed before it finished. Nothing was charged.
        </p>
      )}

      {plan?.status === 'past_due' && (
        <Panel title="Your last payment did not go through">
          <p className="blp-text text-tan">Payment failed.</p>
          <p className="blp-text mt-2">{failed?.failure_reason ?? 'The card could not be charged.'} Update your card with “Manage billing” below and the charge is tried again.</p>
        </Panel>
      )}

      <Panel title="Your plan" action={state ? <Status tone={state.tone}>{state.label}</Status> : undefined} flush>
        {!plan ? (
          <p className="blp-dim px-5 py-6 md:px-6">No plan is set up yet. Your coach will add it.</p>
        ) : (
          <Facts
            items={[
              { label: 'Plan', value: planSummary(plan) },
              ...(subscription && plan.status === 'active' && plan.current_period_end ? [{ label: plan.cancel_at_period_end ? 'Ends on' : 'Next charge', value: moment(plan.current_period_end) }] : []),
              ...(subscription && plan.status === 'active' && !plan.current_period_end && plan.first_charge_date ? [{ label: 'First charge', value: day(plan.first_charge_date) }] : []),
              ...(plan.type === 'session_pack' && plan.status === 'active' ? [{ label: 'Sessions left', value: `${plan.sessions_remaining ?? 0} of ${plan.sessions_included ?? 0}` }] : []),
              ...(plan.type === 'per_session' ? [{ label: 'How it works', value: 'Your coach requests payment as sessions come up. Requests appear on this page.' }] : []),
            ]}
          />
        )}
      </Panel>

      {toStart && plan && (
        <Panel title={start.mode === 'now' ? 'Payment needed' : 'Add your card'}>
          <p className="blp-text mb-4">
            {start.mode === 'now'
              ? subscription
                ? `${money(plan.amount_cents, plan.currency)} today, then on the same day each month.`
                : `${money(plan.amount_cents, plan.currency)} today, once.`
              : `First charge on ${day(plan.first_charge_date)}. You add your card now and nothing is charged until then.`}
          </p>
          {connected ? (
            <ActionForm action={startPlanPayment}>
              <input type="hidden" name="from" value="billing" />
              <Submit pending="Opening checkout">{start.mode === 'now' ? 'Continue to payment' : 'Add your card'}</Submit>
            </ActionForm>
          ) : (
            <p className="blp-dim">Payment is not open yet. Your coach will let you know when it is.</p>
          )}
        </Panel>
      )}

      {waiting.length > 0 && (
        <Panel title="Waiting to be paid" flush>
          <div className="blp-rows">
            {waiting.map((p) => (
              <div key={p.id} className="blp-row grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div className="min-w-0">
                  <p className="blp-strong tabular-nums">{money(p.amount_cents, p.currency)}</p>
                  <p className="blp-dim break-words">
                    {p.description ?? 'Payment'} · requested {moment(p.created_at)}
                  </p>
                </div>
                {connected ? (
                  <ActionForm action={payRequest}>
                    <input type="hidden" name="payment_id" value={p.id} />
                    <Submit size="sm" pending="Opening checkout">
                      Pay now
                    </Submit>
                  </ActionForm>
                ) : (
                  <p className="blp-dim">Payment is not open yet.</p>
                )}
              </div>
            ))}
          </div>
        </Panel>
      )}

      <Panel title="Card and invoices">
        <p className="blp-text mb-4">Change the card on file and download invoices on Stripe’s secure billing page.</p>
        {connected ? (
          <ActionForm action={manageBilling}>
            <Submit variant="ghost" pending="Opening">
              Manage billing
            </Submit>
          </ActionForm>
        ) : (
          <p className="blp-dim">Billing is not open yet.</p>
        )}
        <p className="blp-dim">To change or end your plan, talk to your coach.</p>
      </Panel>

      <Panel title="Payments" flush>
        <PaymentRows payments={history} />
      </Panel>
    </Page>
  )
}
