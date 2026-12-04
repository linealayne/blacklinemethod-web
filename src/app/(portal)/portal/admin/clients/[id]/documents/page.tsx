import { getDb, requireStaff } from '@/lib/portal/auth'
import { fileHref } from '@/lib/portal/audit'
import { setDocumentShare } from '@/lib/portal/actions/documents'
import { Submit } from '@/components/portal/forms'
import { Empty, Panel, Status, TextLink } from '@/components/portal/ui'

export default async function ClientDocuments({ params }: { params: { id: string } }) {
  const supabase = getDb()
  // Row level security returns the documents this admin manages. An admin's
  // "all clients" document reaches this client when the admin is their
  // coach; the owner's reaches every client.
  const [, { data: documents }, { data: client }, { data: owners }] = await Promise.all([
    requireStaff(),
    supabase.from('documents').select('id, title, file_path, file_name, visibility, owner_id, document_clients(client_id)').order('title'),
    supabase.from('clients').select('coach_id').eq('id', params.id).maybeSingle(),
    supabase.from('profiles').select('id').eq('role', 'owner'),
  ])
  const ownerIds = new Set((owners ?? []).map((o) => o.id))

  const rows = (documents ?? []).map((doc) => {
    const everyone = doc.visibility === 'all_clients' && (doc.owner_id === client?.coach_id || ownerIds.has(doc.owner_id))
    const direct = doc.document_clients.some((d) => d.client_id === params.id)
    return { ...doc, everyone, direct }
  })

  return (
    <Panel title="Documents" action={<TextLink href="/portal/admin/documents">Upload or manage</TextLink>} flush>
      {rows.length === 0 ? (
        <Empty>You have not uploaded any documents yet.</Empty>
      ) : (
        <div className="blp-rows">
          {rows.map((doc) => (
            <div key={doc.id} className="blp-row grid-cols-[minmax(0,1fr)_auto] items-center">
              <div className="min-w-0">
                <p className="blp-strong break-words">{doc.title}</p>
                <div className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-1">
                  {doc.everyone ? <Status tone="live">Shared with all clients</Status> : doc.direct ? <Status tone="live">Shared with this client</Status> : <Status>Not shared</Status>}
                  <a href={fileHref('documents', doc.file_path)} target="_blank" rel="noopener noreferrer" className="bl-label inline-flex min-h-[44px] items-center hover:text-offwhite">
                    Open
                  </a>
                </div>
              </div>
              {!doc.everyone && doc.visibility === 'specific' && (
                <form action={setDocumentShare}>
                  <input type="hidden" name="document_id" value={doc.id} />
                  <input type="hidden" name="client_id" value={params.id} />
                  <input type="hidden" name="share" value={doc.direct ? 'off' : 'on'} />
                  <Submit variant="ghost" size="sm" pending={doc.direct ? 'Stopping' : 'Sharing'}>
                    {doc.direct ? 'Stop sharing' : 'Share'}
                  </Submit>
                </form>
              )}
            </div>
          ))}
        </div>
      )}
    </Panel>
  )
}
