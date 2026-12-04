'use server'

import { revalidatePath } from 'next/cache'
import { requireStaff } from '@/lib/portal/auth'
import { UUID, fail, intOrNull, str, strOrNull } from '@/lib/portal/form'
import type { FormState } from '@/components/portal/forms'

const refresh = () => revalidatePath('/portal/admin', 'layout')

const clientIds = (data: FormData) => Array.from(new Set(data.getAll('client_ids').map(String).filter((id) => UUID.test(id))))

/** Saves an uploaded file as a document and shares it. */
export async function createDocument(_: FormState, data: FormData): Promise<FormState> {
  const { supabase, profile } = await requireStaff()
  const title = str(data, 'title')
  const path = str(data, 'file_path')
  const visibility = str(data, 'visibility')
  if (!title) return { error: 'Give the document a title.' }
  if (!path) return { error: 'Choose the file first and wait for it to upload.' }
  if (!path.startsWith(`library/${profile.id}/`)) return { error: 'That file was not uploaded by you.' }
  if (!['all_clients', 'specific'].includes(visibility)) return { error: 'Choose who can see it.' }
  const size = intOrNull(data, 'file_size')

  const { data: created, error } = await supabase
    .from('documents')
    .insert({
      owner_id: profile.id,
      title,
      description: strOrNull(data, 'description'),
      file_path: path,
      file_name: strOrNull(data, 'file_name'),
      mime_type: strOrNull(data, 'file_type'),
      size_bytes: size !== null && !Number.isNaN(size) ? size : null,
      visibility,
    })
    .select('id')
    .single()
  if (error || !created) return fail(error)

  const ids = visibility === 'specific' ? clientIds(data) : []
  if (ids.length) {
    // Row level security drops any client that is not the admin's own.
    const { error: shareError } = await supabase.from('document_clients').insert(ids.map((client_id) => ({ document_id: created.id, client_id })))
    if (shareError) {
      refresh()
      return { error: 'The document was saved, but it could not be shared with every client chosen.' }
    }
  }
  refresh()
  return { ok: 'Document saved.' }
}

export async function updateDocument(_: FormState, data: FormData): Promise<FormState> {
  const { supabase } = await requireStaff()
  const id = str(data, 'document_id')
  if (!UUID.test(id)) return { error: 'Document not found.' }
  const title = str(data, 'title')
  const visibility = str(data, 'visibility')
  if (!title) return { error: 'Give the document a title.' }
  if (!['all_clients', 'specific'].includes(visibility)) return { error: 'Choose who can see it.' }

  const { data: rows, error } = await supabase.from('documents').update({ title, description: strOrNull(data, 'description'), visibility }).eq('id', id).select('id')
  if (error) return fail(error)
  if (!rows?.length) return { error: 'Document not found.' }

  // Replace the list of clients it is shared with (among the admin's own).
  const wanted = visibility === 'specific' ? clientIds(data) : []
  const { data: current } = await supabase.from('document_clients').select('client_id').eq('document_id', id)
  const have = (current ?? []).map((r) => r.client_id)
  const remove = have.filter((c) => !wanted.includes(c))
  const add = wanted.filter((c) => !have.includes(c))
  if (remove.length) await supabase.from('document_clients').delete().eq('document_id', id).in('client_id', remove)
  if (add.length) await supabase.from('document_clients').insert(add.map((client_id) => ({ document_id: id, client_id })))
  refresh()
  return { ok: 'Saved.' }
}

export async function deleteDocument(data: FormData) {
  const { supabase } = await requireStaff()
  const id = str(data, 'document_id')
  if (!UUID.test(id)) return
  const { data: doc } = await supabase.from('documents').select('file_path').eq('id', id).maybeSingle()
  if (!doc) return
  const { error } = await supabase.from('documents').delete().eq('id', id)
  if (!error) await supabase.storage.from('documents').remove([doc.file_path])
  refresh()
}

/** From a client's Documents tab: share or stop sharing one document. */
export async function setDocumentShare(data: FormData) {
  const { supabase } = await requireStaff()
  const documentId = str(data, 'document_id')
  const clientId = str(data, 'client_id')
  if (!UUID.test(documentId) || !UUID.test(clientId)) return
  if (str(data, 'share') === 'on') {
    await supabase.from('document_clients').upsert({ document_id: documentId, client_id: clientId }, { onConflict: 'document_id,client_id', ignoreDuplicates: true })
  } else {
    await supabase.from('document_clients').delete().eq('document_id', documentId).eq('client_id', clientId)
  }
  refresh()
}
