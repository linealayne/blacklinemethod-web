import { Shell } from '@/components/portal/Shell'
import { requireClient } from '@/lib/portal/auth'

/** The client's side of the portal. Reached only after onboarding is done. */
export default async function ClientLayout({ children }: { children: React.ReactNode }) {
  const { client } = await requireClient()
  const links = [
    { label: 'Home', href: '/portal/home' },
    { label: 'Labs', href: '/portal/labs' },
    { label: 'My plan', href: '/portal/plan' },
    { label: 'Check-in', href: '/portal/checkin' },
    { label: 'Documents', href: '/portal/documents' },
    { label: 'Billing', href: '/portal/billing' },
  ]
  return (
    <Shell links={links} name={client.full_name.split(/\s+/)[0]} home="/portal/home">
      {children}
    </Shell>
  )
}
