'use client'

import { useOptimistic } from 'react'
import { addNote, deleteNote } from '@/lib/portal/actions/clients'
import { ActionForm, ConfirmSubmit, Submit } from './forms'
import { Empty, Panel, TextAreaField } from './ui'

interface Note {
  id: string
  body: string
  when: string
}

/**
 * Private notes. A new note appears the moment it is sent and is replaced by
 * the saved one; if the save fails it goes away and the form says why.
 */
export function Notes({ clientId, notes }: { clientId: string; notes: Note[] }) {
  const [shown, add] = useOptimistic(notes, (list, body: string) => [{ id: '', body, when: 'Saving' }, ...list])
  return (
    <>
      <Panel title="New note">
        <ActionForm
          action={addNote}
          resetOnOk
          onSend={(data) => {
            const body = String(data.get('body') ?? '').trim()
            if (body) add(body)
          }}
        >
          <input type="hidden" name="client_id" value={clientId} />
          <TextAreaField label="Note" name="body" required help="Private. The client never sees notes." />
          <Submit pending="Adding">Add note</Submit>
        </ActionForm>
      </Panel>
      <Panel title="Notes" flush>
        {!shown.length ? (
          <Empty>No notes yet.</Empty>
        ) : (
          <div className="blp-rows">
            {shown.map((note) => (
              <div key={note.id || 'sending'} className="blp-row grid-cols-1">
                <p className="bl-label">{note.when}</p>
                <p className="blp-text whitespace-pre-wrap break-words">{note.body}</p>
                {note.id ? (
                  <form action={deleteNote}>
                    <input type="hidden" name="note_id" value={note.id} />
                    <ConfirmSubmit confirm="Press again to remove">Remove</ConfirmSubmit>
                  </form>
                ) : (
                  // the height of the Remove button, so nothing moves when it arrives
                  <span className="block h-11" aria-hidden="true" />
                )}
              </div>
            ))}
          </div>
        )}
      </Panel>
    </>
  )
}
