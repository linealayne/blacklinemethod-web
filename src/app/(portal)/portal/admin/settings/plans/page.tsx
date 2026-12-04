import { requireStaff } from '@/lib/portal/auth'
import { planSummary } from '@/lib/portal/format'
import { deletePlanTemplate, savePlanTemplate } from '@/lib/portal/actions/settings'
import { ActionForm, ConfirmSubmit, Submit } from '@/components/portal/forms'
import { Empty, Panel, SelectField, TextField } from '@/components/portal/ui'

const TYPES = [
  { value: 'monthly_subscription', label: 'Monthly subscription' },
  { value: 'session_pack', label: 'Session pack' },
  { value: 'per_session', label: 'Per session' },
]

type Template = { id: string; name: string; type: string; amount_cents: number | null; billing_interval: string | null; sessions_included: number | null }

function TemplateFields({ template }: { template?: Template }) {
  const k = template?.id ?? 'new'
  const cents = template?.amount_cents
  const dollars = cents === null || cents === undefined ? '' : (cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)
  return (
    <>
      {template && <input type="hidden" name="template_id" value={template.id} />}
      <div className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-4">
        <TextField label="Name" name="name" id={`n-${k}`} defaultValue={template?.name ?? ''} required placeholder="Coaching, monthly" />
        <SelectField label="Plan type" name="plan_type" id={`t-${k}`} defaultValue={template?.type ?? 'monthly_subscription'} options={TYPES} />
        <TextField label="Amount (USD)" name="amount" id={`a-${k}`} inputMode="decimal" defaultValue={dollars} placeholder="315" />
        <TextField label="Sessions in the pack" name="sessions_included" id={`s-${k}`} inputMode="numeric" defaultValue={template?.sessions_included ?? ''} help="Session packs only." />
      </div>
    </>
  )
}

export default async function PlanTemplates() {
  const { supabase } = await requireStaff()
  const { data } = await supabase.from('plan_templates').select('*').order('name')
  const templates = data ?? []

  return (
    <>
      <p className="blp-text max-w-[44rem]">
        A plan template is a starting price you can pick when adding a client or setting up their billing. It only fills the form. The amount a client is charged always comes from the plan saved on their own record.
      </p>

      <Panel title="Your plan templates" flush>
        {templates.length === 0 ? (
          <Empty>No plan templates yet.</Empty>
        ) : (
          <div className="blp-rows">
            {templates.map((t) => (
              <details key={t.id} className="group">
                <summary className="blp-row cursor-pointer list-none grid-cols-1">
                  <span className="blp-strong break-words">{t.name}</span>
                  <span className="blp-dim">{planSummary(t)}</span>
                </summary>
                <div className="border-t border-hairline px-5 py-5 md:px-6">
                  <ActionForm action={savePlanTemplate}>
                    <TemplateFields template={t} />
                    <Submit size="sm" pending="Saving">
                      Save
                    </Submit>
                  </ActionForm>
                  <form action={deletePlanTemplate} className="mt-2">
                    <input type="hidden" name="template_id" value={t.id} />
                    <ConfirmSubmit confirm="Press again to remove">Remove template</ConfirmSubmit>
                  </form>
                </div>
              </details>
            ))}
          </div>
        )}
      </Panel>

      <Panel title="Add a plan template">
        <ActionForm action={savePlanTemplate} resetOnOk>
          <TemplateFields />
          <Submit pending="Adding">Add template</Submit>
        </ActionForm>
      </Panel>
    </>
  )
}
