import { Submit } from '@/components/portal/forms'
import type { Metadata } from 'next'
import { AuthFrame } from '@/components/portal/Shell'
import { Button } from '@/components/ui/button'
import { TextLink } from '@/components/portal/ui'
import { confirmLink } from '@/lib/portal/actions/auth'

export const metadata: Metadata = { title: 'Continue' }

/**
 * Where emailed links land: /portal/auth/confirm?token_hash=...&type=...
 * The token is only verified when the button is pressed (see confirmLink).
 */
export default function ConfirmPage({ searchParams }: { searchParams: { token_hash?: string; type?: string; expired?: string } }) {
  const { token_hash: tokenHash, type, expired } = searchParams
  const valid = Boolean(tokenHash && type && ['invite', 'recovery', 'magiclink'].includes(type))

  if (expired || !valid) {
    return (
      <AuthFrame label="Client portal" title="This link has expired." foot={<TextLink href="/portal/login">Back to sign in</TextLink>}>
        <p className="blp-text mb-7">Links work once and for a limited time. Request a new one and it will arrive in a moment.</p>
        <Button asChild className="w-full">
          <a href="/portal/forgot">Send a new link</a>
        </Button>
      </AuthFrame>
    )
  }

  return (
    <AuthFrame label="Client portal" title={type === 'invite' ? 'Welcome.' : 'Continue.'}>
      <p className="blp-text mb-7">{type === 'magiclink' ? 'Press continue to sign in.' : 'Press continue to choose your password and sign in.'}</p>
      <form action={confirmLink}>
        <input type="hidden" name="token_hash" value={tokenHash} />
        <input type="hidden" name="type" value={type} />
        <Submit className="w-full" pending="Opening">
          Continue
        </Submit>
      </form>
    </AuthFrame>
  )
}
