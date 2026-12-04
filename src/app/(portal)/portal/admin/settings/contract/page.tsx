import { getDb, requireStaff } from '@/lib/portal/auth'
import { moment } from '@/lib/portal/format'
import { deleteContractDraft, saveContractDraft } from '@/lib/portal/actions/settings'
import { ActionForm, ConfirmSubmit, Submit } from '@/components/portal/forms'
import { Empty, Panel, Status, TextAreaField, TextField } from '@/components/portal/ui'

export default async function ContractSettings() {
  const [, { data }] = await Promise.all([requireStaff(), getDb().from('contract_versions').select('*').order('version', { ascending: false })])
  const versions = data ?? []
  const draft = versions.find((v) => v.status === 'draft')
  const published = versions.filter((v) => v.status === 'published')
  const current = published[0]

  return (
    <>
      <p className="blp-text max-w-[44rem]">
        New clients read and sign the latest published version during onboarding. A published version is locked for good, so every signature points at the exact text that was signed. To change the agreement, write a new version and publish it. Have your attorney review the text before you publish.
      </p>

      {!current && (
        <Panel title="Nothing published yet">
          <p className="blp-text">Clients cannot finish onboarding until an agreement is published.</p>
        </Panel>
      )}

      <Panel title={draft ? `Draft (will become version ${draft.version})` : 'Write a new version'}>
        <ActionForm action={saveContractDraft}>
          {draft && <input type="hidden" name="contract_id" value={draft.id} />}
          <TextField label="Title" name="title" defaultValue={draft?.title ?? current?.title ?? 'Client agreement'} required />
          <TextAreaField
            label="Agreement text"
            name="body"
            defaultValue={draft?.body ?? current?.body ?? ''}
            required
            className="[&_textarea]:min-h-[360px]"
            help="Plain text. Line breaks are kept exactly as typed."
          />
          <div className="flex flex-wrap items-center gap-3">
            <Submit name="intent" value="draft" variant="ghost" pending="Saving">
              Save draft
            </Submit>
            <Submit name="intent" value="publish" pending="Publishing">
              Publish this version
            </Submit>
          </div>
        </ActionForm>
        {draft && (
          <form action={deleteContractDraft} className="mt-2">
            <input type="hidden" name="contract_id" value={draft.id} />
            <ConfirmSubmit confirm="Press again to discard" pending="Discarding">Discard the draft</ConfirmSubmit>
          </form>
        )}
      </Panel>

      <Panel title="Published versions" flush>
        {published.length === 0 ? (
          <Empty>No version has been published.</Empty>
        ) : (
          <div className="blp-rows">
            {published.map((v) => (
              <details key={v.id} className="group">
                <summary className="blp-row cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto]">
                  <span className="blp-strong break-words">
                    Version {v.version} · {v.title}
                  </span>
                  {v.id === current?.id ? <Status tone="live">Current</Status> : <Status>Superseded</Status>}
                  <span className="blp-dim col-span-2">Published {moment(v.published_at, true)}</span>
                </summary>
                <div className="border-t border-hairline px-5 py-5 md:px-6">
                  <div className="blp-contract" tabIndex={0} role="region" aria-label={`Agreement version ${v.version}`}>
                    {v.body}
                  </div>
                </div>
              </details>
            ))}
          </div>
        )}
      </Panel>
    </>
  )
}
