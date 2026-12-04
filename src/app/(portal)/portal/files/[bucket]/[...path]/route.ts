import { NextResponse, type NextRequest } from 'next/server'
import { getViewer } from '@/lib/portal/auth'
import { UUID } from '@/lib/portal/form'

const BUCKETS = ['lab-files', 'checkin-photos', 'documents'] as const
const TTL_SECONDS = 60

/**
 * The only way a private file is ever opened: /portal/files/<bucket>/<path>.
 * The signed address is made with the viewer's own session, so storage
 * policies decide whether they may read the object; it lasts one minute.
 * Opening a lab file or a check-in photo is written to the audit log first.
 */
export async function GET(_: NextRequest, { params }: { params: { bucket: string; path: string[] } }) {
  const viewer = await getViewer()
  if (!viewer?.profile) return new NextResponse('Not found', { status: 404 })
  const bucket = BUCKETS.find((b) => b === params.bucket)
  const path = params.path.map((segment) => decodeURIComponent(segment)).join('/')
  if (!bucket || !path || path.includes('..')) return new NextResponse('Not found', { status: 404 })

  const { data, error } = await viewer.supabase.storage.from(bucket).createSignedUrl(path, TTL_SECONDS)
  if (error || !data?.signedUrl) return new NextResponse('Not found', { status: 404 })

  if (bucket !== 'documents') {
    const clientId = params.path[0]
    if (UUID.test(clientId)) {
      await viewer.supabase.from('audit_log').insert({
        action: 'download',
        entity: bucket === 'lab-files' ? 'lab_file' : 'checkin_photo',
        client_id: clientId,
        meta: { path },
      })
    }
  }

  const response = NextResponse.redirect(data.signedUrl, 302)
  response.headers.set('Cache-Control', 'private, no-store')
  response.headers.set('Referrer-Policy', 'no-referrer')
  return response
}
