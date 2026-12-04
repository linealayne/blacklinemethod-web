import type { Metadata } from 'next'
import { AuthFrame } from '@/components/portal/Shell'
import { ActionForm, Submit } from '@/components/portal/forms'
import { TextField, TextLink } from '@/components/portal/ui'
import { requestLink } from '@/lib/portal/actions/auth'

export const metadata: Metadata = { title: 'Set or reset your password' }

export default function ForgotPage() {
  return (
    <AuthFrame label="Client portal" title="Set your password." foot={<TextLink href="/portal/login">Back to sign in</TextLink>}>
      <p className="blp-text mb-7">Enter the email address your portal access was set up with. We will send a link that lets you choose a password.</p>
      <ActionForm action={requestLink}>
        <TextField label="Email" name="email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" required />
        <Submit className="mt-2 w-full" pending="Sending">
          Send the link
        </Submit>
      </ActionForm>
    </AuthFrame>
  )
}
