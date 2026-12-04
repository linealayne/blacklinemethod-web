import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { requireClient } from '@/lib/portal/auth'
import { firstCharge, planAwaitingPayment, settleReturn } from '@/lib/portal/billing'
import { day, planSummary } from '@/lib/portal/format'
import { finishIfNothingDue, STEPS } from '@/lib/portal/onboarding'
import { beginOnboarding, signAgreement, startPlanPayment, submitIntake } from '@/lib/portal/actions/client'
import { createAdminClient } from '@/lib/supabase/admin'
import { stripeConfigured } from '@/lib/stripe/server'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { ActionForm, Submit } from '@/components/portal/forms'
import { Shell } from '@/components/portal/Shell'
import { StepHeading } from '@/components/portal/StepTop'
import { CheckField, Panel, SelectField, TextAreaField, TextField } from '@/components/portal/ui'

export const metadata: Metadata = { title: 'Getting started' }

function Steps({ current }: { current: string }) {
  const at = STEPS.findIndex((s) => s.key === current)
  return (
    <ol className="mb-8 grid grid-cols-4 gap-2" aria-label="Steps">
      {STEPS.map((step, i) => (
        <li key={step.key} aria-current={i === at ? 'step' : undefined} className="min-w-0">
          <span aria-hidden="true" className={`mb-2 block h-px ${i <= at ? 'bg-offwhite' : 'bg-hairline'}`} />
          <span className={`bl-label block truncate ${i === at ? 'text-offwhite' : i < at ? 'text-label-strong' : ''}`}>
            <span className="text-tan">{String(i + 1).padStart(2, '0')}</span>
            <span className="ml-2 hidden sm:inline">{step.label}</span>
          </span>
          <span className="sr-only sm:hidden">{step.label}</span>
        </li>
      ))}
    </ol>
  )
}

export default async function OnboardingPage({ searchParams }: { searchParams: { paid?: string } }) {
  const { client, onboarding, supabase } = await requireClient({ onboarded: false })
  let step = onboarding?.step ?? 'welcome'
  if (step === 'done') redirect('/portal/home')

  // Back from Stripe, or a plan that needs no payment: settle before drawing.
  if (step === 'payment') {
    if (searchParams.paid === '1') await settleReturn(client.id)
    await finishIfNothingDue(client.id)
    const { data: fresh } = await supabase.from('onboarding').select('step').eq('client_id', client.id).maybeSingle()
    step = fresh?.step ?? step
    if (step === 'done') redirect('/portal/home')
  }

  const first = client.full_name.split(/\s+/)[0]

  return (
    <Shell links={[]} name={first} home="/portal/onboarding">
      <div className="bl-wrap max-w-[760px] pb-24 pt-8 md:pt-12">
        <p className="bl-label mb-3 text-tan">Getting started</p>
        <StepHeading step={step}>{step === 'welcome' ? `Welcome, ${first}.` : step === 'intake' ? 'About you.' : step === 'contract' ? 'The agreement.' : 'Payment.'}</StepHeading>
        <span className="bl-rule mb-8 mt-7" aria-hidden="true" />
        <Steps current={step} />

        {step === 'welcome' && (
          <div className="space-y-6">
            <p className="bl-lead">This is your private portal. Your plan, your labs, your weekly check-in and your billing live here, shared only with your coach{client.coach_name ? `, ${client.coach_name}` : ''}.</p>
            <p className="blp-text">Getting set up takes a few minutes: a short set of questions, the client agreement, and payment. You can stop at any point and pick up where you left off.</p>
            <form action={beginOnboarding}>
              <Button type="submit" size="lg">
                Begin
              </Button>
            </form>
          </div>
        )}

        {step === 'intake' && <Intake />}
        {step === 'contract' && <Agreement />}
        {step === 'payment' && <Payment clientId={client.id} waiting={searchParams.paid === '1'} cancelled={searchParams.paid === '0'} />}
      </div>
    </Shell>
  )
}

async function Intake() {
  const { supabase } = await requireClient({ onboarded: false })
  const { data: questions } = await supabase.from('intake_questions').select('id, prompt, help_text, kind, options, required').eq('active', true).order('position').order('created_at')
  return (
    <ActionForm action={submitIntake}>
      <p className="blp-text mb-8">Your answers go to your coach and nobody else. Answer as fully as you can; it shapes where your plan starts.</p>
      {(questions ?? []).map((q) => {
        const name = `q_${q.id}`
        const label = q.required ? q.prompt : `${q.prompt} (optional)`
        const options = Array.isArray(q.options) ? q.options.map(String) : []
        if (q.kind === 'long_text') return <TextAreaField key={q.id} label={label} name={name} help={q.help_text ?? undefined} required={q.required} className="[&_textarea]:min-h-[110px]" />
        if (q.kind === 'yes_no' || q.kind === 'single_choice') {
          const choices = q.kind === 'yes_no' ? ['Yes', 'No'] : options
          return <SelectField key={q.id} label={label} name={name} help={q.help_text ?? undefined} required={q.required} defaultValue="" options={[{ value: '', label: 'Choose' }, ...choices.map((c) => ({ value: c, label: c }))]} />
        }
        return <TextField key={q.id} label={label} name={name} help={q.help_text ?? undefined} required={q.required} type={q.kind === 'date' ? 'date' : 'text'} inputMode={q.kind === 'number' ? 'decimal' : undefined} autoComplete="off" />
      })}
      <div className="mt-3">
        <Submit size="lg" pending="Saving">
          Continue
        </Submit>
      </div>
    </ActionForm>
  )
}

async function Agreement() {
  const { supabase } = await requireClient({ onboarded: false })
  const { data: contract } = await supabase.from('contract_versions').select('id, version, title, body').eq('status', 'published').order('version', { ascending: false }).limit(1).maybeSingle()
  if (!contract) {
    return (
      <Panel title="Almost there">
        <p className="blp-text">Your agreement is being prepared. Your coach will let you know when it is ready to sign, and this page will pick up here.</p>
      </Panel>
    )
  }
  return (
    <ActionForm action={signAgreement}>
      <input type="hidden" name="contract_id" value={contract.id} />
      <p className="blp-text mb-4">Read the agreement in full, then sign below. A copy of the version you sign is kept with your record.</p>
      <Label htmlFor="agreement-text">
        {contract.title} · version {contract.version}
      </Label>
      <div id="agreement-text" className="blp-contract mb-6 mt-2" tabIndex={0} role="region" aria-label="Agreement text">
        {contract.body}
      </div>
      <CheckField name="agree" label="I have read this agreement in full and I agree to it." required />
      <TextField label="Type your full legal name to sign" name="signed_name" autoComplete="name" required help="Typing your name here is your signature. The date, time and your network address are recorded with it." className="mt-2" />
      <div className="mt-5">
        <Submit size="lg" pending="Signing">
          Sign and continue
        </Submit>
      </div>
    </ActionForm>
  )
}

async function Payment({ clientId, waiting, cancelled }: { clientId: string; waiting: boolean; cancelled: boolean }) {
  // The plan and its price are read on the server, from the plans table.
  const plan = await planAwaitingPayment(createAdminClient(), clientId)
  if (!plan) return null
  const start = plan.type === 'monthly_subscription' ? firstCharge(plan.first_charge_date) : { mode: 'now' as const }

  return (
    <div className="space-y-6">
      {waiting && (
        <p className="blp-help" role="status">
          Your payment is being confirmed. This usually takes a few seconds. <a href="/portal/onboarding?paid=1" className="text-offwhite underline underline-offset-4">Check again</a>
        </p>
      )}
      {cancelled && (
        <p className="blp-help" role="status">
          Checkout was closed before it finished. Nothing was charged.
        </p>
      )}
      <Panel title="Your plan" flush>
        <dl className="blp-rows">
          <div className="blp-row sm:grid-cols-[11rem_minmax(0,1fr)]">
            <dt className="bl-label pt-[3px]">Plan</dt>
            <dd className="blp-strong">{planSummary(plan)}</dd>
          </div>
          <div className="blp-row sm:grid-cols-[11rem_minmax(0,1fr)]">
            <dt className="bl-label pt-[3px]">{start.mode === 'now' ? 'Charged' : 'First charge'}</dt>
            <dd className="blp-text">
              {start.mode === 'now'
                ? plan.type === 'monthly_subscription'
                  ? 'Today, then on the same day each month.'
                  : 'Today, once.'
                : `${day(plan.first_charge_date)}. You add your card now and nothing is charged until then.`}
            </dd>
          </div>
        </dl>
      </Panel>
      {stripeConfigured() ? (
        <ActionForm action={startPlanPayment}>
          <input type="hidden" name="from" value="onboarding" />
          <Submit size="lg" pending="Opening checkout">
            {start.mode === 'now' ? 'Continue to payment' : 'Add your card'}
          </Submit>
          <p className="blp-dim mt-4">Payment is handled by Stripe on a secure page. Your card details never touch this site.</p>
        </ActionForm>
      ) : (
        <p className="blp-text">Payment is not open yet. Your coach will let you know when it is, and this page will pick up here.</p>
      )}
    </div>
  )
}
