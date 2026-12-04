import type { Metadata } from 'next'
import { getDb, requireStaff } from '@/lib/portal/auth'
import { fileHref } from '@/lib/portal/audit'
import { moment } from '@/lib/portal/format'
import { createDocument, deleteDocument, updateDocument } from '@/lib/portal/actions/documents'
import { ActionForm, ConfirmSubmit, Submit } from '@/components/portal/forms'
import { Uploader } from '@/components/portal/Uploader'
import { CheckField, Empty, Page, Panel, SelectField, Status, TextAreaField, TextField, TextLink } from '@/components/portal/ui'

export const metadata: Metadata = { title: 'Documents' }

const VISIBILITY = [
  { value: 'all_clients', label: 'All clients' },
  { value: 'specific', label: 'Only the clients ticked below' },
]

function ClientChecks({ clients, checked, prefix }: { clients: { id: string; full_name: string }[]; checked: string[]; prefix: string }) {
  if (clients.length === 0) return null
  return (
    <fieldset className="mb-4">
      <legend className="mb-1 block font-sans text-[10px] uppercase tracking-[0.2em] text-label">Share with</legend>
      <div className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
        {clients.map((client) => (
          <CheckField key={client.id} id={`${prefix}-${client.id}`} name="client_ids" value={client.id} defaultChecked={checked.includes(client.id)} label={client.full_name} />
        ))}
      </div>
      <p className="blp-help">Used only when visibility is set to specific clients.</p>
    </fieldset>
  )
}

export default async function DocumentsPage() {
  const supabase = getDb()
  const [{ profile }, { data: documents }, { data: clients }] = await Promise.all([
    requireStaff(),
    supabase.from('documents').select('*, document_clients(client_id)').order('created_at', { ascending: false }),
    supabase.from('clients').select('id, full_name').neq('status', 'ended').order('full_name'),
  ])
  const roster = clients ?? []

  return (
    <Page label="Documents" title="Documents." lead="Upload a file once and share it: the training manual, a nutrition guide, a contract. Files are private and open only through a link that expires in a minute.">
      <Panel title="Upload a document">
        <ActionForm action={createDocument} resetOnOk>
          <div className="grid gap-x-8 sm:grid-cols-2">
            <TextField label="Title" name="title" required />
            <SelectField label="Who can see it" name="visibility" defaultValue="all_clients" options={VISIBILITY} />
          </div>
          <Uploader
            bucket="documents"
            folder={`library/${profile.id}`}
            accept="application/pdf,image/jpeg,image/png,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            maxMb={50}
            label="File"
            help="PDF, Word document, or image. Up to 50 MB."
            required
          />
          <TextAreaField label="Description" name="description" className="[&_textarea]:min-h-[72px]" help="Optional. Shown to clients under the title." />
          <ClientChecks clients={roster} checked={[]} prefix="new" />
          <Submit pending="Saving">Save document</Submit>
        </ActionForm>
      </Panel>

      <Panel title={`${documents?.length ?? 0} document${documents?.length === 1 ? '' : 's'}`} flush>
        {!documents?.length ? (
          <Empty>No documents yet.</Empty>
        ) : (
          <div className="blp-rows">
            {documents.map((doc) => {
              const shared = doc.document_clients.map((d) => d.client_id)
              return (
                <details key={doc.id} className="group">
                  <summary className="blp-row cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto]">
                    <span className="blp-strong break-words">{doc.title}</span>
                    <Status tone={doc.visibility === 'all_clients' ? 'live' : 'rest'}>{doc.visibility === 'all_clients' ? 'All clients' : `${shared.length} client${shared.length === 1 ? '' : 's'}`}</Status>
                    <span className="blp-dim col-span-2 break-words">
                      {doc.file_name ?? 'File'} · added {moment(doc.created_at)}
                    </span>
                    <span className="bl-label col-span-2 group-open:hidden">Edit</span>
                  </summary>
                  <div className="border-t border-hairline px-5 py-5 md:px-6">
                    <TextLink href={fileHref('documents', doc.file_path)} external className="mb-3">
                      Open the file
                    </TextLink>
                    <ActionForm action={updateDocument}>
                      <input type="hidden" name="document_id" value={doc.id} />
                      <div className="grid gap-x-8 sm:grid-cols-2">
                        <TextField label="Title" name="title" id={`t-${doc.id}`} defaultValue={doc.title} required />
                        <SelectField label="Who can see it" name="visibility" id={`v-${doc.id}`} defaultValue={doc.visibility} options={VISIBILITY} />
                      </div>
                      <TextAreaField label="Description" name="description" id={`d-${doc.id}`} defaultValue={doc.description ?? ''} className="[&_textarea]:min-h-[72px]" />
                      <ClientChecks clients={roster} checked={shared} prefix={doc.id} />
                      <Submit size="sm" pending="Saving">
                        Save
                      </Submit>
                    </ActionForm>
                    <form action={deleteDocument} className="mt-2">
                      <input type="hidden" name="document_id" value={doc.id} />
                      <ConfirmSubmit confirm="Press again to delete" pending="Deleting">Delete document</ConfirmSubmit>
                    </form>
                  </div>
                </details>
              )
            })}
          </div>
        )}
      </Panel>
    </Page>
  )
}
