import { requireStaff } from '@/lib/portal/auth'
import { deleteIntakeQuestion, saveIntakeQuestion } from '@/lib/portal/actions/settings'
import { ActionForm, ConfirmSubmit, Submit } from '@/components/portal/forms'
import { CheckField, Empty, Panel, SelectField, Status, TextAreaField, TextField } from '@/components/portal/ui'

const KINDS = [
  { value: 'short_text', label: 'Short answer' },
  { value: 'long_text', label: 'Long answer' },
  { value: 'number', label: 'Number' },
  { value: 'yes_no', label: 'Yes or no' },
  { value: 'single_choice', label: 'Pick one from a list' },
  { value: 'date', label: 'Date' },
]
const KIND_LABEL = Object.fromEntries(KINDS.map((k) => [k.value, k.label]))

type Question = { id: string; prompt: string; help_text: string | null; kind: string; options: unknown; required: boolean; position: number; active: boolean }

function QuestionFields({ question }: { question?: Question }) {
  const k = question?.id ?? 'new'
  const options = Array.isArray(question?.options) ? (question.options as unknown[]).map(String).join('\n') : ''
  return (
    <>
      {question && <input type="hidden" name="question_id" value={question.id} />}
      <TextField label="Question" name="prompt" id={`q-${k}`} defaultValue={question?.prompt ?? ''} required />
      <div className="grid gap-x-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_7rem]">
        <SelectField label="Answer type" name="kind" id={`k-${k}`} defaultValue={question?.kind ?? 'long_text'} options={KINDS} />
        <TextField label="Hint under the question" name="help_text" id={`h-${k}`} defaultValue={question?.help_text ?? ''} />
        <TextField label="Order" name="position" id={`p-${k}`} inputMode="numeric" defaultValue={question?.position ?? ''} />
      </div>
      <TextAreaField label="Choices" name="options" id={`o-${k}`} defaultValue={options} className="[&_textarea]:min-h-[88px]" help="Only for “pick one from a list”. One choice per line." />
      <div className="flex flex-wrap gap-x-8">
        <CheckField label="Required" name="required" id={`r-${k}`} defaultChecked={question?.required ?? true} />
        {question && <CheckField label="Active (asked during onboarding)" name="active" id={`a-${k}`} defaultChecked={question.active} />}
      </div>
    </>
  )
}

export default async function IntakeSettings() {
  const { supabase } = await requireStaff()
  const { data } = await supabase.from('intake_questions').select('*').order('position').order('created_at')
  const questions = data ?? []

  return (
    <>
      <p className="blp-text max-w-[44rem]">
        New clients answer these once, during onboarding. Their answers are saved with the wording of the question as it was asked, so editing a question later never changes an answer already given.
      </p>

      <Panel title="Questions" flush>
        {questions.length === 0 ? (
          <Empty>No questions. Onboarding skips the intake step until you add one.</Empty>
        ) : (
          <div className="blp-rows">
            {questions.map((q, i) => (
              <details key={q.id} className="group">
                <summary className="blp-row cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto]">
                  <span className="blp-strong break-words">
                    <span className="mr-3 text-tan tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                    {q.prompt}
                  </span>
                  <Status tone={q.active ? 'live' : 'rest'}>{q.active ? 'Active' : 'Hidden'}</Status>
                  <span className="blp-dim col-span-2">
                    {KIND_LABEL[q.kind] ?? q.kind} · {q.required ? 'required' : 'optional'}
                  </span>
                </summary>
                <div className="border-t border-hairline px-5 py-5 md:px-6">
                  <ActionForm action={saveIntakeQuestion}>
                    <QuestionFields question={q} />
                    <Submit size="sm" pending="Saving">
                      Save
                    </Submit>
                  </ActionForm>
                  <form action={deleteIntakeQuestion} className="mt-2">
                    <input type="hidden" name="question_id" value={q.id} />
                    <ConfirmSubmit confirm="Press again to remove">Remove question</ConfirmSubmit>
                  </form>
                </div>
              </details>
            ))}
          </div>
        )}
      </Panel>

      <Panel title="Add a question">
        <ActionForm action={saveIntakeQuestion} resetOnOk>
          <QuestionFields />
          <Submit pending="Adding">Add question</Submit>
        </ActionForm>
      </Panel>
    </>
  )
}
