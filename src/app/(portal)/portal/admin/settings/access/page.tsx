import { notFound } from 'next/navigation'
import { requireStaff } from '@/lib/portal/auth'
import { addAdmin } from '@/lib/portal/actions/records'
import { ActionForm, Submit } from '@/components/portal/forms'
import { Panel, Status, TextField } from '@/components/portal/ui'

/** Who may sign in as an admin. This page exists for the owner alone. */
export default async function AccessSettings() {
  const { supabase, isOwner } = await requireStaff()
  if (!isOwner) notFound()
  const [{ data: allowlist }, { data: profiles }] = await Promise.all([
    supabase.from('staff_allowlist').select('email, display_name, role').order('role', { ascending: false }).order('display_name'),
    supabase.from('profiles').select('email, role').in('role', ['owner', 'coach']),
  ])
  const joined = new Set((profiles ?? []).map((p) => (p.email ?? '').toLowerCase()))

  return (
    <>
      <p className="blp-text max-w-[44rem]">
        Only the emails listed here can sign in as an admin. A coach sees their own clients and their own revenue, and nothing else. To let someone in, add their email, then have them open the sign-in page, choose “Set or reset your password”, and follow the link sent to that address.
      </p>

      <Panel title="Admins" flush>
        <div className="blp-rows">
          {(allowlist ?? []).map((a) => (
            <div key={a.email} className="blp-row grid-cols-[minmax(0,1fr)_auto]">
              <span className="blp-strong break-words">{a.display_name}</span>
              <Status tone={joined.has(a.email) ? 'live' : 'warn'}>{joined.has(a.email) ? 'Signed in before' : 'Has not signed in'}</Status>
              <span className="blp-dim col-span-2 break-all">
                {a.email} · {a.role === 'owner' ? 'sees every client' : 'sees their own clients'}
              </span>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Add a coach">
        <ActionForm action={addAdmin} resetOnOk>
          <div className="grid gap-x-8 sm:grid-cols-2">
            <TextField label="Name" name="display_name" required autoComplete="off" help="Shown to their clients as “Your coach”." />
            <TextField label="Email" name="email" type="email" required autoComplete="off" autoCapitalize="none" />
          </div>
          <Submit pending="Adding">Add coach</Submit>
        </ActionForm>
      </Panel>
    </>
  )
}
