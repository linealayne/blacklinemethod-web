import { Shell } from '@/components/portal/Shell'
import type { NavLink } from '@/components/portal/PortalNav'
import { requireStaff } from '@/lib/portal/auth'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { profile, isOwner } = await requireStaff()

  const links: NavLink[] = [
    { label: 'Dashboard', href: '/portal/admin', exact: true },
    { label: 'Clients', href: '/portal/admin/clients' },
    { label: 'Check-ins', href: '/portal/admin/checkins' },
    { label: 'Meal plans', href: '/portal/admin/meal-plans' },
    { label: 'Documents', href: '/portal/admin/documents' },
    { label: 'Settings', href: '/portal/admin/settings/markers', section: '/portal/admin/settings' },
  ]
  // Built on the server: a coach's page never receives this entry.
  if (isOwner) links.push({ label: 'Activity', href: '/portal/admin/activity' })

  // Both the owner and a coach are labelled "Admin". Nothing else.
  return (
    <Shell links={links} badge="Admin" name={profile.display_name} home="/portal/admin">
      {children}
    </Shell>
  )
}
