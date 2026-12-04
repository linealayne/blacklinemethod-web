import { requireStaff } from '@/lib/portal/auth'
import { moment } from '@/lib/portal/format'
import { addNote, deleteNote } from '@/lib/portal/actions/clients'
import { ActionForm, ConfirmSubmit, Submit } from '@/components/portal/forms'
import { Empty, Panel, TextAreaField } from '@/components/portal/ui'

export default async function ClientNotes({ params }: { params: { id: string } }) {
  const { supabase } = await requireStaff()
  const { data: notes } = await supabase.from('client_notes').select('id, body, created_at').eq('client_id', params.id).order('created_at', { ascending: false })

  return (
    <>
      <Panel title="New note">
        <ActionForm action={addNote} resetOnOk>
          <input type="hidden" name="client_id" value={params.id} />
          <TextAreaField label="Note" name="body" required help="Private. The client never sees notes." />
          <Submit pending="Adding">Add note</Submit>
        </ActionForm>
      </Panel>
      <Panel title="Notes" flush>
        {!notes?.length ? (
          <Empty>No notes yet.</Empty>
        ) : (
          <div className="blp-rows">
            {notes.map((note) => (
              <div key={note.id} className="blp-row grid-cols-1">
                <p className="bl-label">{moment(note.created_at, true)}</p>
                <p className="blp-text whitespace-pre-wrap break-words">{note.body}</p>
                <form action={deleteNote}>
                  <input type="hidden" name="note_id" value={note.id} />
                  <ConfirmSubmit confirm="Press again to remove">Remove</ConfirmSubmit>
                </form>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </>
  )
}
