import { Submit } from '@/components/portal/forms'
import type { Metadata } from 'next'
import { AuthFrame } from '@/components/portal/Shell'
import { signOut } from '@/lib/portal/actions/auth'

export const metadata: Metadata = { title: 'No access' }

export default function NoAccessPage() {
  return (
    <AuthFrame label="Client portal" title="No portal access.">
      <p className="blp-text mb-7">This account is not linked to a client record. If you think that is a mistake, contact your coach.</p>
      <form action={signOut}>
        <Submit variant="ghost" className="w-full" pending="Signing out">
          Sign out
        </Submit>
      </form>
    </AuthFrame>
  )
}
