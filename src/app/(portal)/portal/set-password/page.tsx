import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { AuthFrame } from '@/components/portal/Shell'
import { ActionForm, Submit } from '@/components/portal/forms'
import { TextField } from '@/components/portal/ui'
import { setPassword } from '@/lib/portal/actions/auth'
import { getViewer } from '@/lib/portal/auth'

export const metadata: Metadata = { title: 'Choose a password' }

export default async function SetPasswordPage() {
  const viewer = await getViewer()
  if (!viewer) redirect('/portal/login')

  return (
    <AuthFrame label="Client portal" title="Choose a password.">
      <p className="blp-text mb-7">{viewer.profile?.email ? `Signed in as ${viewer.profile.email}. ` : ''}You will use this password each time you sign in.</p>
      <ActionForm action={setPassword}>
        <TextField label="New password" name="password" type="password" autoComplete="new-password" minLength={10} required help="At least 10 characters." />
        <TextField label="Repeat it" name="confirm" type="password" autoComplete="new-password" minLength={10} required />
        <Submit className="mt-2 w-full" pending="Saving">
          Save and continue
        </Submit>
      </ActionForm>
    </AuthFrame>
  )
}
