import { saveMealPlan } from '@/lib/portal/actions/meals'
import { cleanContent } from '@/lib/portal/meals'
import { ActionForm, Submit } from './forms'
import { MealPlanEditor } from './MealPlanEditor'
import { SelectField, TextAreaField, TextField } from './ui'

/** The form around the plan builder: title, who can see it, the note, the days. */
export function MealPlanForm({ plan }: { plan: { id: string; title: string; kind: string; content: unknown; coach_note: string | null; status: string; is_template: boolean } }) {
  return (
    <ActionForm action={saveMealPlan}>
      <input type="hidden" name="plan_id" value={plan.id} />
      <div className="grid gap-x-8 sm:grid-cols-2">
        <TextField label="Title" name="title" defaultValue={plan.title} required />
        {plan.is_template ? (
          <input type="hidden" name="status" value="draft" />
        ) : (
          <SelectField
            label="Visibility"
            name="status"
            defaultValue={plan.status}
            help="Only the active plan is shown to the client."
            options={[
              { value: 'draft', label: 'Draft (hidden from the client)' },
              { value: 'active', label: 'Active (the client sees it)' },
              { value: 'archived', label: 'Archived' },
            ]}
          />
        )}
      </div>
      {plan.kind === 'structured' && (
        <div className="mb-6 mt-2">
          <MealPlanEditor initial={cleanContent(plan.content)} />
        </div>
      )}
      <TextAreaField label={plan.is_template ? 'Note' : 'Note to the client'} name="coach_note" defaultValue={plan.coach_note ?? ''} className="[&_textarea]:min-h-[88px]" help={plan.is_template ? 'Copied with the template.' : 'Shown above the plan.'} />
      <Submit pending="Saving">{plan.is_template ? 'Save template' : 'Save plan'}</Submit>
    </ActionForm>
  )
}
