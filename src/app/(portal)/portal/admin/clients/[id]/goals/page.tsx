import { requireStaff } from '@/lib/portal/auth'
import { day, num } from '@/lib/portal/format'
import { goalProgress } from '@/lib/portal/goals'
import { deleteGoal, saveGoal } from '@/lib/portal/actions/records'
import { ActionForm, ConfirmSubmit, Submit } from '@/components/portal/forms'
import { Empty, Panel, Progress, SelectField, Status, TextAreaField, TextField } from '@/components/portal/ui'

const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'achieved', label: 'Achieved' },
  { value: 'paused', label: 'Paused' },
  { value: 'dropped', label: 'Dropped' },
]

type Goal = { id: string; title: string; description: string | null; unit: string | null; start_value: number | null; target_value: number | null; current_value: number | null; due_date: string | null; status: string }

function GoalFields({ goal, clientId }: { goal?: Goal; clientId: string }) {
  const k = goal?.id ?? 'new'
  return (
    <>
      <input type="hidden" name="client_id" value={clientId} />
      {goal && <input type="hidden" name="goal_id" value={goal.id} />}
      <div className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-6">
        <TextField label="Goal" name="title" id={`t-${k}`} defaultValue={goal?.title ?? ''} required className="lg:col-span-3" />
        <TextField label="Unit" name="unit" id={`u-${k}`} defaultValue={goal?.unit ?? ''} placeholder="lb, %, sessions" />
        <TextField label="Due date" name="due_date" id={`d-${k}`} type="date" defaultValue={goal?.due_date ?? ''} />
        <SelectField label="Status" name="status" id={`s-${k}`} defaultValue={goal?.status ?? 'active'} options={STATUS_OPTIONS} />
        <TextField label="Start" name="start_value" id={`sv-${k}`} inputMode="decimal" defaultValue={num(goal?.start_value)} className="lg:col-span-2" />
        <TextField label="Target" name="target_value" id={`tv-${k}`} inputMode="decimal" defaultValue={num(goal?.target_value)} className="lg:col-span-2" />
        <TextField label="Current" name="current_value" id={`cv-${k}`} inputMode="decimal" defaultValue={num(goal?.current_value)} className="lg:col-span-2" help="Update this as they progress." />
      </div>
      <TextAreaField label="Detail" name="description" id={`ds-${k}`} defaultValue={goal?.description ?? ''} className="[&_textarea]:min-h-[72px]" help="Optional. The client sees it." />
    </>
  )
}

export default async function ClientGoals({ params }: { params: { id: string } }) {
  const { supabase } = await requireStaff()
  const { data: goals } = await supabase.from('goals').select('*').eq('client_id', params.id).order('status').order('due_date', { ascending: true, nullsFirst: false })

  return (
    <>
      <Panel title="New goal">
        <ActionForm action={saveGoal} resetOnOk>
          <GoalFields clientId={params.id} />
          <Submit pending="Adding">Add goal</Submit>
        </ActionForm>
      </Panel>

      <Panel title="Goals" flush>
        {!goals?.length ? (
          <Empty>No goals yet.</Empty>
        ) : (
          <div className="blp-rows">
            {goals.map((goal) => {
              const pct = goalProgress(goal)
              return (
                <details key={goal.id} className="group">
                  <summary className="blp-row cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto]">
                    <span className="blp-strong break-words">{goal.title}</span>
                    <Status tone={goal.status === 'active' ? 'live' : goal.status === 'achieved' ? 'warn' : 'rest'}>{goal.status}</Status>
                    <span className="blp-dim col-span-2">
                      {goal.target_value !== null ? `${num(goal.current_value) || 'No reading'} of ${num(goal.target_value)} ${goal.unit ?? ''}` : 'No numeric target'}
                      {goal.due_date ? ` · due ${day(goal.due_date)}` : ''}
                    </span>
                    {pct !== null && (
                      <span className="col-span-2 mt-2 block">
                        <Progress value={pct} label={`${goal.title}: ${pct}% of the way`} />
                      </span>
                    )}
                    <span className="bl-label col-span-2 mt-1 group-open:hidden">Edit</span>
                  </summary>
                  <div className="border-t border-hairline px-5 py-5 md:px-6">
                    <ActionForm action={saveGoal}>
                      <GoalFields goal={goal} clientId={params.id} />
                      <Submit size="sm" pending="Saving">
                        Save goal
                      </Submit>
                    </ActionForm>
                    <form action={deleteGoal} className="mt-2">
                      <input type="hidden" name="goal_id" value={goal.id} />
                      <ConfirmSubmit confirm="Press again to remove">Remove goal</ConfirmSubmit>
                    </form>
                  </div>
                </details>
              )
            })}
          </div>
        )}
      </Panel>
    </>
  )
}
