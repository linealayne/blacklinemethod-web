import type { Metadata } from 'next'
import { AuthFrame } from '@/components/portal/Shell'
import { ActionForm, Submit } from '@/components/portal/forms'
import { TextField, TextLink } from '@/components/portal/ui'
import { signIn } from '@/lib/portal/actions/auth'
import { supabaseConfigured } from '@/lib/supabase/env'

export const metadata: Metadata = { title: 'Sign in' }

export default function LoginPage() {
  return (
    <AuthFrame
      label="Client portal"
      title="Sign in."
      foot={
        <div className="flex flex-col">
          <TextLink href="/portal/forgot">Set or reset your password</TextLink>
          <p className="blp-dim mt-3">Access is by invitation. If you are a client and have not received yours, contact your coach.</p>
        </div>
      }
    >
      {supabaseConfigured ? (
        <ActionForm action={signIn}>
          <TextField label="Email" name="email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" required />
          <TextField label="Password" name="password" type="password" autoComplete="current-password" required />
          <Submit className="mt-2 w-full" pending="Signing in">
            Sign in
          </Submit>
        </ActionForm>
      ) : (
        <p className="blp-text">The portal is not connected yet. Please check back shortly.</p>
      )}
    </AuthFrame>
  )
}
