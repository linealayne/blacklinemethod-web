import type { Metadata } from 'next'
import { requireStaff } from '@/lib/portal/auth'
import { coachList } from '@/lib/portal/admin-data'
import { planSummary, STATUS_LABEL } from '@/lib/portal/format'
import { createClientRecord } from '@/lib/portal/actions/clients'
import { ActionForm, Submit } from '@/components/portal/forms'
import { PlanFields } from '@/components/portal/PlanFields'
import { Page, Panel, SelectField, TextField } from '@/components/portal/ui'

export const metadata: Metadata = { title: 'Add client' }

export default async function NewClientPage() {
  const { supabase, profile, isOwner } = await requireStaff()
  const [coaches, { data: templates }] = await Promise.all([coachList(supabase), supabase.from('plan_templates').select('*').order('name')])

  return (
    <Page label="Clients" title="Add a client." back={{ href: '/portal/admin/clients', label: 'Clients' }} narrow>
      <ActionForm action={createClientRecord} className="space-y-8">
        <Panel title="Client">
          <div className="grid gap-x-8 sm:grid-cols-2">
            <TextField label="Full name" name="full_name" autoComplete="off" required />
            <TextField label="Email" name="email" type="email" autoComplete="off" inputMode="email" autoCapitalize="none" help="Needed before you can send the invite." />
            <TextField label="Phone" name="phone" type="tel" autoComplete="off" />
            <TextField label="Start date" name="start_date" type="date" />
            <SelectField label="Status" name="status" defaultValue="lead" options={['lead', 'onboarding', 'active', 'paused'].map((s) => ({ value: s, label: STATUS_LABEL[s] }))} />
            {isOwner && <SelectField label="Coach" name="coach_id" defaultValue={profile.id} options={coaches.map((c) => ({ value: c.id, label: c.display_name }))} />}
          </div>
        </Panel>

        <Panel title="Plan">
          {templates && templates.length > 0 && (
            <SelectField
              label="Start from a plan template"
              name="template_id"
              defaultValue=""
              className="mb-2"
              help="A template fills the type and amount. Leave it on None to type them below."
              options={[{ value: '', label: 'None' }, ...templates.map((t) => ({ value: t.id, label: `${t.name} (${planSummary(t)})` }))]}
            />
          )}
          <PlanFields optional />
        </Panel>

        <div className="flex flex-wrap items-center gap-4">
          <Submit pending="Adding">Add client</Submit>
          <p className="blp-dim">You can send the portal invite from the client’s page once they are added.</p>
        </div>
      </ActionForm>
    </Page>
  )
}
