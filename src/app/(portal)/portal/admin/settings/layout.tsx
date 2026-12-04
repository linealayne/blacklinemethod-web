import type { Metadata } from 'next'
import { requireStaff } from '@/lib/portal/auth'
import { PendingArea } from '@/components/portal/navigation'
import { Tabs } from '@/components/portal/Tabs'

export const metadata: Metadata = { title: 'Settings' }

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const { isOwner } = await requireStaff()
  const base = '/portal/admin/settings'
  const tabs = [
    { label: 'Lab markers', href: `${base}/markers` },
    { label: 'Agreement', href: `${base}/contract` },
    { label: 'Intake questions', href: `${base}/intake` },
    { label: 'Plan templates', href: `${base}/plans` },
  ]
  // Added on the server, for the owner only.
  if (isOwner) tabs.push({ label: 'Access', href: `${base}/access` })

  return (
    <div className="bl-wrap pb-24 pt-8 md:pt-12">
      <p className="bl-label mb-3 text-tan">Practice</p>
      <h1 className="bl-h3">Settings.</h1>
      <div className="mt-7">
        <Tabs tabs={tabs} label="Settings sections" />
      </div>
      <div className="mt-8">
        <PendingArea scope={base}>{children}</PendingArea>
      </div>
    </div>
  )
}
