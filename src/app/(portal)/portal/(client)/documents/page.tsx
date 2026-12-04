import type { Metadata } from 'next'
import { requireClient } from '@/lib/portal/auth'
import { fileHref } from '@/lib/portal/audit'
import { moment } from '@/lib/portal/format'
import { Empty, Page, Panel, TextLink } from '@/components/portal/ui'

export const metadata: Metadata = { title: 'Documents' }

export default async function ClientDocuments() {
  const { supabase } = await requireClient()
  // Row level security returns only the documents shared with this client.
  const { data: documents } = await supabase.from('documents').select('id, title, description, file_path, created_at').order('title')

  return (
    <Page label="Documents" title="Documents." lead="Guides and paperwork your coach has shared with you. Each link opens a private copy that expires after a minute.">
      <Panel flush>
        {!documents?.length ? (
          <Empty>Nothing has been shared with you yet.</Empty>
        ) : (
          <div className="blp-rows">
            {documents.map((doc) => (
              <div key={doc.id} className="blp-row grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div className="min-w-0">
                  <p className="blp-strong break-words">{doc.title}</p>
                  <p className="blp-dim break-words">{doc.description ?? `Added ${moment(doc.created_at)}`}</p>
                </div>
                <TextLink href={fileHref('documents', doc.file_path)} external>
                  Open
                </TextLink>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </Page>
  )
}
