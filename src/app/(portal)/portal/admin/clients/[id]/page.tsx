import { notFound } from 'next/navigation'
import { getDb, requireStaff } from '@/lib/portal/auth'
import { coachList } from '@/lib/portal/admin-data'
import { moment, STATUS_LABEL, WEEKDAYS } from '@/lib/portal/format'
import { deleteClientRecord, inviteClient, reassignCoach, updateClientRecord } from '@/lib/portal/actions/clients'
import { ActionForm, ConfirmSubmit, Submit } from '@/components/portal/forms'
import { Facts, Panel, SelectField, Status, TextAreaField, TextField } from '@/components/portal/ui'

const STEP_LABEL: Record<string, string> = { welcome: 'Not started', intake: 'Intake questions', contract: 'Agreement', payment: 'Payment', done: 'Complete' }

export default async function ClientOverview({ params }: { params: { id: string } }) {
  const supabase = getDb()
  const [{ isOwner }, { data: client }, { data: onboarding }, coaches, { count: billed }] = await Promise.all([
    requireStaff(),
    supabase.from('clients').select('*').eq('id', params.id).maybeSingle(),
    supabase.from('onboarding').select('*').eq('client_id', params.id).maybeSingle(),
    coachList(supabase),
    supabase.from('plans').select('id', { count: 'exact', head: true }).eq('client_id', params.id).neq('status', 'draft'),
  ])
  if (!client) notFound()

  const answers = Array.isArray(onboarding?.intake_answers) ? (onboarding.intake_answers as { prompt?: string; answer?: string }[]) : []

  return (
    <>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Panel title="Details">
          <ActionForm action={updateClientRecord}>
            <input type="hidden" name="client_id" value={client.id} />
            <div className="grid gap-x-8 sm:grid-cols-2">
              <TextField label="Full name" name="full_name" defaultValue={client.full_name} required />
              <TextField
                label="Email"
                name="email"
                type="email"
                inputMode="email"
                autoCapitalize="none"
                defaultValue={client.email ?? ''}
                readOnly={Boolean(client.profile_id)}
                help={client.profile_id ? 'This is their sign-in address and cannot be changed here.' : 'Needed before you can send the invite.'}
              />
              <TextField label="Phone" name="phone" type="tel" defaultValue={client.phone ?? ''} />
              <TextField label="Start date" name="start_date" type="date" defaultValue={client.start_date ?? ''} />
              <SelectField label="Status" name="status" defaultValue={client.status} options={Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))} />
              <SelectField label="Weekly check-in day" name="checkin_day" defaultValue={String(client.checkin_day)} options={WEEKDAYS.map((label, i) => ({ value: String(i), label }))} />
              <TextField label="Glide username" name="glide_username" defaultValue={client.glide_username ?? ''} autoCapitalize="none" help="Stored for the Glide link on their home page." />
            </div>
            <TextAreaField label="Pinned note" name="notes" defaultValue={client.notes ?? ''} help="Only admins see this. The client never does." className="mt-1" />
            <Submit pending="Saving">Save details</Submit>
          </ActionForm>
        </Panel>

        <div className="space-y-8">
          <Panel title="Portal access">
            <div className="mb-5 space-y-2">
              {client.profile_id ? (
                <Status tone={onboarding?.step === 'done' ? 'live' : 'warn'}>{onboarding?.step === 'done' ? 'Onboarded' : 'Invited'}</Status>
              ) : (
                <Status tone="rest">Not invited</Status>
              )}
              <p className="blp-dim">
                {client.invited_at ? `Invite last sent ${moment(client.invited_at, true)}.` : 'No invite has been sent.'}
                {client.profile_id && onboarding ? ` Onboarding: ${STEP_LABEL[onboarding.step] ?? onboarding.step}.` : ''}
              </p>
            </div>
            <ActionForm action={inviteClient}>
              <input type="hidden" name="client_id" value={client.id} />
              <Submit variant={client.invited_at ? 'ghost' : 'default'} pending="Sending" className="w-full">
                {client.invited_at ? 'Send the invite again' : 'Send the invite'}
              </Submit>
            </ActionForm>
            <p className="blp-dim">The email holds a one-time link to set a password. It contains nothing about their health.</p>
          </Panel>

          {isOwner && (
            <Panel title="Coach">
              <ActionForm action={reassignCoach}>
                <input type="hidden" name="client_id" value={client.id} />
                <SelectField label="Assigned coach" name="coach_id" defaultValue={client.coach_id ?? ''} options={[...(client.coach_id ? [] : [{ value: '', label: 'Unassigned' }]), ...coaches.map((c) => ({ value: c.id, label: c.display_name }))]} />
                <Submit variant="ghost" pending="Saving" className="w-full">
                  Reassign
                </Submit>
              </ActionForm>
            </Panel>
          )}
        </div>
      </div>

      <Panel title="Onboarding" flush>
        {!onboarding || (!onboarding.signed_at && answers.length === 0) ? (
          <p className="blp-dim px-5 py-6 md:px-6">Nothing yet. Their intake answers and signed agreement appear here once they complete onboarding.</p>
        ) : (
          <Facts
            items={[
              ...(onboarding.signed_at
                ? [
                    {
                      label: 'Agreement',
                      value: `Signed by ${onboarding.signed_name} on ${moment(onboarding.signed_at, true)} Central. Version ${onboarding.contract_version}. IP ${onboarding.signed_ip ?? 'not recorded'}.`,
                    },
                  ]
                : [{ label: 'Agreement', value: 'Not signed yet.' }]),
              ...answers.map((a, i) => ({ label: `Intake ${i + 1}`, value: (
                <>
                  <span className="blp-dim block">{a.prompt}</span>
                  <span className="mt-1 block whitespace-pre-wrap">{a.answer || 'No answer'}</span>
                </>
              ) })),
            ]}
          />
        )}
      </Panel>

      {isOwner && !billed && (
        <Panel title="Remove">
          <form action={deleteClientRecord} className="flex flex-wrap items-center gap-4">
            <input type="hidden" name="client_id" value={client.id} />
            <ConfirmSubmit confirm="Press again to delete" pending="Deleting">Delete this client</ConfirmSubmit>
            <p className="blp-dim">Deletes the client and everything recorded for them. To keep the history, set the status to Ended instead.</p>
          </form>
        </Panel>
      )}
    </>
  )
}
