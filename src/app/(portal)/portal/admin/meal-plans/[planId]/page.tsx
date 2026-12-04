import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getDb, requireStaff } from '@/lib/portal/auth'
import { UUID } from '@/lib/portal/form'
import { createMealPlan, deleteMealPlan } from '@/lib/portal/actions/meals'
import { ActionForm, ConfirmSubmit, Submit } from '@/components/portal/forms'
import { MealPlanForm } from '@/components/portal/MealPlanForm'
import { Page, Panel, SelectField } from '@/components/portal/ui'

export const metadata: Metadata = { title: 'Meal plan template' }

export default async function MealPlanTemplate({ params }: { params: { planId: string } }) {
  const supabase = getDb()
  if (!UUID.test(params.planId)) notFound()
  const [, { data: plan }, { data: clients }] = await Promise.all([
    requireStaff(),
    supabase.from('meal_plans').select('*').eq('id', params.planId).eq('is_template', true).maybeSingle(),
    supabase.from('clients').select('id, full_name').neq('status', 'ended').order('full_name'),
  ])
  if (!plan) notFound()

  return (
    <Page label="Meal plan template" title={plan.title} back={{ href: '/portal/admin/meal-plans', label: 'Templates' }}>
      <Panel title="Template">
        <MealPlanForm plan={plan} />
      </Panel>

      <div className="grid items-start gap-8 lg:grid-cols-2">
        <Panel title="Use for a client">
          {clients?.length ? (
            <ActionForm action={createMealPlan}>
              <input type="hidden" name="template_id" value={plan.id} />
              <SelectField label="Client" name="client_id" options={clients.map((c) => ({ value: c.id, label: c.full_name }))} help="Makes a draft copy on their record for you to adjust. Save the template first." />
              <Submit variant="ghost" pending="Copying">
                Copy to this client
              </Submit>
            </ActionForm>
          ) : (
            <p className="blp-dim">Add a client first.</p>
          )}
        </Panel>
        <Panel title="Remove">
          <form action={deleteMealPlan} className="space-y-4">
            <input type="hidden" name="plan_id" value={plan.id} />
            <p className="blp-dim">Deleting a template does not touch plans already copied to clients.</p>
            <ConfirmSubmit confirm="Press again to delete" pending="Deleting">Delete template</ConfirmSubmit>
          </form>
        </Panel>
      </div>
    </Page>
  )
}
