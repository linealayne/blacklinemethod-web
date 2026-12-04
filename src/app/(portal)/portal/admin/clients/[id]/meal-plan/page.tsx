import { PortalLink as Link } from '@/components/portal/PortalLink'
import { getDb, requireStaff } from '@/lib/portal/auth'
import { moment } from '@/lib/portal/format'
import { addMealPlanPdf, createMealPlan } from '@/lib/portal/actions/meals'
import { ActionForm, Submit } from '@/components/portal/forms'
import { Uploader } from '@/components/portal/Uploader'
import { Empty, Panel, SelectField, Status, TextField } from '@/components/portal/ui'

export default async function ClientMealPlans({ params }: { params: { id: string } }) {
  const supabase = getDb()
  const [, { data: plans }, { data: templates }] = await Promise.all([
    requireStaff(),
    supabase.from('meal_plans').select('id, title, kind, status, updated_at').eq('client_id', params.id).order('updated_at', { ascending: false }),
    supabase.from('meal_plans').select('id, title').eq('is_template', true).order('title'),
  ])
  const order = { active: 0, draft: 1, archived: 2 } as Record<string, number>
  const sorted = (plans ?? []).slice().sort((a, b) => order[a.status] - order[b.status])

  return (
    <>
      <Panel title="Meal plans" flush>
        {sorted.length === 0 ? (
          <Empty>No meal plan yet. Build one below, start from a template, or upload a PDF.</Empty>
        ) : (
          <div className="blp-rows">
            {sorted.map((plan) => (
              <Link key={plan.id} href={`/portal/admin/clients/${params.id}/meal-plan/${plan.id}`} className="blp-row grid-cols-[minmax(0,1fr)_auto]">
                <span className="blp-strong break-words">{plan.title}</span>
                <Status tone={plan.status === 'active' ? 'live' : plan.status === 'draft' ? 'warn' : 'rest'}>{plan.status}</Status>
                <span className="blp-dim col-span-2">
                  {plan.kind === 'pdf' ? 'PDF' : 'Structured plan'} · updated {moment(plan.updated_at)}
                </span>
              </Link>
            ))}
          </div>
        )}
      </Panel>

      <div className="grid items-start gap-8 lg:grid-cols-2">
        <Panel title="Build a plan">
          <ActionForm action={createMealPlan}>
            <input type="hidden" name="client_id" value={params.id} />
            <TextField label="Title" name="title" placeholder="Phase one" help="Leave blank to use the template’s title." />
            <SelectField
              label="Start from"
              name="template_id"
              defaultValue=""
              options={[{ value: '', label: 'A blank week' }, ...(templates ?? []).map((t) => ({ value: t.id, label: `Template: ${t.title}` }))]}
              help="A template is copied. Editing the copy never changes the template."
            />
            <Submit pending="Creating">Create and edit</Submit>
          </ActionForm>
        </Panel>

        <Panel title="Or upload a PDF">
          <ActionForm action={addMealPlanPdf} resetOnOk>
            <input type="hidden" name="client_id" value={params.id} />
            <TextField label="Title" name="title" id="pdf-title" required />
            <Uploader bucket="documents" folder={`meal-plans/${params.id}`} accept="application/pdf" maxMb={50} label="PDF" help="Up to 50 MB. Stored privately." required />
            <SelectField
              label="Visibility"
              name="status"
              id="pdf-status"
              defaultValue="draft"
              options={[
                { value: 'draft', label: 'Draft (hidden from the client)' },
                { value: 'active', label: 'Active (the client sees it)' },
              ]}
            />
            <Submit pending="Saving">Save PDF plan</Submit>
          </ActionForm>
        </Panel>
      </div>
    </>
  )
}
