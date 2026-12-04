import { SelectField, TextField } from './ui'

export interface PlanValues {
  type?: string | null
  amount_cents?: number | null
  sessions_included?: number | null
  first_charge_date?: string | null
}

/**
 * The plan fields, shared by "add client" and the billing tab. Amounts are
 * typed here by an admin and stored in the plans table; that table is the
 * only place a price ever comes from.
 */
export function PlanFields({ plan, optional = false }: { plan?: PlanValues | null; optional?: boolean }) {
  const dollars = plan?.amount_cents === null || plan?.amount_cents === undefined ? '' : (plan.amount_cents / 100).toFixed(plan.amount_cents % 100 === 0 ? 0 : 2)
  return (
    <div className="grid gap-x-8 sm:grid-cols-2">
      <SelectField
        label="Plan type"
        name="plan_type"
        defaultValue={plan?.type ?? ''}
        options={[
          ...(optional ? [{ value: '', label: 'No plan yet' }] : []),
          { value: 'monthly_subscription', label: 'Monthly subscription' },
          { value: 'session_pack', label: 'Session pack' },
          { value: 'per_session', label: 'Per session' },
        ]}
      />
      <TextField label="Amount (USD)" name="amount" inputMode="decimal" placeholder="315" defaultValue={dollars} help="Per month, per pack, or per session. Leave blank to set it later." />
      <TextField label="Sessions in the pack" name="sessions_included" inputMode="numeric" defaultValue={plan?.sessions_included ?? ''} help="Session packs only." />
      <TextField
        label="First charge date"
        name="first_charge_date"
        type="date"
        defaultValue={plan?.first_charge_date ?? ''}
        help="Subscriptions only. Set it to their next Trainerize renewal so they are not charged twice."
      />
    </div>
  )
}
