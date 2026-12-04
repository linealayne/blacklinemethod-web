import { requireStaff } from '@/lib/portal/auth'
import { deleteProtocolItem, saveProtocolItem } from '@/lib/portal/actions/records'
import { ActionForm, ConfirmSubmit, Submit } from '@/components/portal/forms'
import { CheckField, Empty, Panel, Status, TextAreaField, TextField } from '@/components/portal/ui'

type Item = { id: string; kind: string; name: string; dose: string | null; timing: string | null; notes: string | null; active: boolean }

function ItemFields({ kind, clientId, item }: { kind: 'supplement' | 'lifestyle'; clientId: string; item?: Item }) {
  const k = item?.id ?? `new-${kind}`
  return (
    <>
      <input type="hidden" name="client_id" value={clientId} />
      <input type="hidden" name="kind" value={kind} />
      {item && <input type="hidden" name="item_id" value={item.id} />}
      <div className={`grid gap-x-6 ${kind === 'supplement' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
        <TextField label={kind === 'supplement' ? 'Supplement' : 'Item'} name="name" id={`n-${k}`} defaultValue={item?.name ?? ''} autoComplete="off" required />
        {kind === 'supplement' && <TextField label="Dose" name="dose" id={`d-${k}`} defaultValue={item?.dose ?? ''} autoComplete="off" />}
        <TextField label="Timing" name="timing" id={`t-${k}`} defaultValue={item?.timing ?? ''} autoComplete="off" placeholder={kind === 'supplement' ? 'With breakfast' : 'Daily, before 10am'} />
      </div>
      <TextAreaField label="Notes" name="notes" id={`o-${k}`} defaultValue={item?.notes ?? ''} className="[&_textarea]:min-h-[72px]" help="Optional. The client sees it." />
      {item && <CheckField label="Active (shown to the client)" name="active" id={`a-${k}`} defaultChecked={item.active} />}
    </>
  )
}

function Section({ kind, title, items, clientId }: { kind: 'supplement' | 'lifestyle'; title: string; items: Item[]; clientId: string }) {
  return (
    <Panel title={title} flush>
      {items.length === 0 ? (
        <Empty>Nothing here yet.</Empty>
      ) : (
        <div className="blp-rows">
          {items.map((item) => (
            <details key={item.id} className="group">
              <summary className="blp-row cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto]">
                <span className="blp-strong break-words">{item.name}</span>
                <Status tone={item.active ? 'live' : 'rest'}>{item.active ? 'Active' : 'Hidden'}</Status>
                <span className="blp-dim col-span-2">{[item.dose, item.timing].filter(Boolean).join(' · ') || 'No dose or timing set'}</span>
                {item.notes && <span className="blp-dim col-span-2 whitespace-pre-wrap">{item.notes}</span>}
                <span className="bl-label col-span-2 group-open:hidden">Edit</span>
              </summary>
              <div className="border-t border-hairline px-5 py-5 md:px-6">
                <ActionForm action={saveProtocolItem}>
                  <ItemFields kind={kind} clientId={clientId} item={item} />
                  <Submit size="sm" pending="Saving">
                    Save
                  </Submit>
                </ActionForm>
                <form action={deleteProtocolItem} className="mt-2">
                  <input type="hidden" name="item_id" value={item.id} />
                  <ConfirmSubmit confirm="Press again to remove">Remove</ConfirmSubmit>
                </form>
              </div>
            </details>
          ))}
        </div>
      )}
      <div className="border-t border-hairline px-5 py-5 md:px-6">
        <ActionForm action={saveProtocolItem} resetOnOk>
          <ItemFields kind={kind} clientId={clientId} />
          <Submit size="sm" variant="ghost" pending="Adding">
            Add {kind === 'supplement' ? 'supplement' : 'lifestyle item'}
          </Submit>
        </ActionForm>
      </div>
    </Panel>
  )
}

export default async function ClientProtocol({ params }: { params: { id: string } }) {
  const { supabase } = await requireStaff()
  const { data } = await supabase.from('protocols').select('*').eq('client_id', params.id).order('position').order('created_at')
  const items = data ?? []
  return (
    <>
      <Section kind="supplement" title="Supplements" items={items.filter((i) => i.kind === 'supplement')} clientId={params.id} />
      <Section kind="lifestyle" title="Lifestyle" items={items.filter((i) => i.kind === 'lifestyle')} clientId={params.id} />
      <p className="blp-dim">A protocol is coaching guidance. Anything that needs a prescription is coordinated with the client’s physician, not listed here.</p>
    </>
  )
}
