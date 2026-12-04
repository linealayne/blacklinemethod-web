import { notFound } from 'next/navigation'
import { PortalLink as Link } from '@/components/portal/PortalLink'
import { getDb, requireStaff } from '@/lib/portal/auth'
import { UUID } from '@/lib/portal/form'
import { PendingArea } from '@/components/portal/navigation'
import { Tabs } from '@/components/portal/Tabs'
import { ClientStatus } from '@/components/portal/ui'

/**
 * A client's record. The read below goes through row level security: a
 * client who is not the viewer's simply does not exist here, and the page
 * is a 404, whatever id is typed into the address bar.
 */
export default async function ClientLayout({ children, params }: { children: React.ReactNode; params: { id: string } }) {
  if (!UUID.test(params.id)) notFound()
  const [, { data: client }] = await Promise.all([requireStaff(), getDb().from('clients').select('id, full_name, status, email').eq('id', params.id).maybeSingle()])
  if (!client) notFound()

  const base = `/portal/admin/clients/${client.id}`
  const tabs = [
    { label: 'Overview', href: base, exact: true },
    { label: 'Billing', href: `${base}/billing` },
    { label: 'Labs', href: `${base}/labs` },
    { label: 'Goals', href: `${base}/goals` },
    { label: 'Check-ins', href: `${base}/checkins` },
    { label: 'Meal plan', href: `${base}/meal-plan` },
    { label: 'Protocol', href: `${base}/protocol` },
    { label: 'Documents', href: `${base}/documents` },
    { label: 'Notes', href: `${base}/notes` },
  ]

  return (
    <div className="bl-wrap pb-24 pt-8 md:pt-12">
      <Link href="/portal/admin/clients" className="bl-label mb-5 inline-flex min-h-[44px] items-center gap-3 transition-colors duration-600 hover:text-offwhite">
        <span aria-hidden="true">&larr;</span>
        Clients
      </Link>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="bl-label mb-3 text-tan">Client</p>
          <h1 className="bl-h3 break-words">{client.full_name}</h1>
        </div>
        <ClientStatus status={client.status} />
      </div>
      <div className="mt-7">
        <Tabs tabs={tabs} label={`${client.full_name}, sections`} />
      </div>
      <div className="mt-8">
        <PendingArea scope={base}>{children}</PendingArea>
      </div>
    </div>
  )
}
