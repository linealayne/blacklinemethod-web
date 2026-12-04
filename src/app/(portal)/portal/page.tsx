import { redirect } from 'next/navigation'
import { getViewer } from '@/lib/portal/auth'

// /portal sends each person to their own side.
export default async function PortalIndex() {
  const viewer = await getViewer()
  if (!viewer) redirect('/portal/login')
  if (!viewer.profile) redirect('/portal/no-access')
  redirect(viewer.profile.role === 'client' ? '/portal/home' : '/portal/admin')
}
