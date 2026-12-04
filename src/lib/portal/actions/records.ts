'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireStaff } from '@/lib/portal/auth'
import { emails, sendPortalEmail } from '@/lib/portal/email'
import { UUID, bool, dateOrNull, fail, intOrNull, numOrNull, str, strOrNull } from '@/lib/portal/form'
import type { FormState } from '@/components/portal/forms'

/**
 * Labs, goals, check-in review and protocols. Every write here goes through
 * the admin's own session, so row level security decides whether the client
 * is theirs. The audit triggers record each lab and check-in change.
 */

const refresh = () => revalidatePath('/portal/admin', 'layout')

/* ------------------------------ Labs ------------------------------ */

export async function createLabReport(_: FormState, data: FormData): Promise<FormState> {
  const { supabase } = await requireStaff()
  const clientId = str(data, 'client_id')
  if (!UUID.test(clientId)) return { error: 'Client not found.' }
  const reportDate = dateOrNull(data, 'report_date')
  if (!reportDate || reportDate === 'invalid') return { error: 'Enter the date of the report.' }

  const filePath = strOrNull(data, 'file_path')
  if (filePath && !filePath.startsWith(`${clientId}/`)) return { error: 'That file does not belong to this client.' }

  const { data: created, error } = await supabase
    .from('lab_reports')
    .insert({ client_id: clientId, report_date: reportDate, lab_name: strOrNull(data, 'lab_name'), file_path: filePath, file_name: filePath ? strOrNull(data, 'file_name') : null })
    .select('id')
    .single()
  if (error || !created) return fail(error)
  refresh()
  redirect(`/portal/admin/clients/${clientId}/labs/${created.id}`)
}

export async function updateLabReport(_: FormState, data: FormData): Promise<FormState> {
  const { supabase } = await requireStaff()
  const id = str(data, 'report_id')
  if (!UUID.test(id)) return { error: 'Report not found.' }
  const reportDate = dateOrNull(data, 'report_date')
  if (!reportDate || reportDate === 'invalid') return { error: 'Enter the date of the report.' }

  const { data: report } = await supabase.from('lab_reports').select('client_id').eq('id', id).maybeSingle()
  if (!report) return { error: 'Report not found.' }
  const filePath = strOrNull(data, 'file_path')
  if (filePath && !filePath.startsWith(`${report.client_id}/`)) return { error: 'That file does not belong to this client.' }

  const { error } = await supabase
    .from('lab_reports')
    .update({
      report_date: reportDate,
      lab_name: strOrNull(data, 'lab_name'),
      coach_note: strOrNull(data, 'coach_note'),
      ...(filePath ? { file_path: filePath, file_name: strOrNull(data, 'file_name') } : {}),
    })
    .eq('id', id)
  if (error) return fail(error)
  refresh()
  return { ok: 'Saved.' }
}

export async function deleteLabReport(data: FormData) {
  const { supabase } = await requireStaff()
  const id = str(data, 'report_id')
  if (!UUID.test(id)) return
  const { data: report } = await supabase.from('lab_reports').select('client_id, file_path').eq('id', id).maybeSingle()
  if (!report) return
  await supabase.from('lab_reports').delete().eq('id', id)
  if (report.file_path) await supabase.storage.from('lab-files').remove([report.file_path])
  refresh()
  redirect(`/portal/admin/clients/${report.client_id}/labs`)
}

function readMarker(data: FormData) {
  const value = numOrNull(data, 'value')
  if (value === null || Number.isNaN(value)) return { error: 'Enter the value as a number.' } as const
  const low = numOrNull(data, 'reference_low')
  const high = numOrNull(data, 'reference_high')
  if (Number.isNaN(low) || Number.isNaN(high)) return { error: 'The reference range must be numbers.' } as const
  if (low !== null && high !== null && low > high) return { error: 'The low end of the range is above the high end.' } as const
  return { value, low, high } as const
}

export async function addLabMarker(_: FormState, data: FormData): Promise<FormState> {
  const { supabase } = await requireStaff()
  const reportId = str(data, 'report_id')
  if (!UUID.test(reportId)) return { error: 'Report not found.' }

  const catalogId = str(data, 'catalog_id')
  let name = str(data, 'marker')
  let unit = strOrNull(data, 'unit')
  const parsed = readMarker(data)
  if ('error' in parsed) return { error: parsed.error }
  let { low, high } = parsed

  // A catalog marker brings its name, unit and default range. Anything
  // typed on the form (from the printed report) overrides the default.
  let catalogRef: string | null = null
  if (UUID.test(catalogId)) {
    const { data: entry } = await supabase.from('marker_catalog').select('*').eq('id', catalogId).maybeSingle()
    if (entry) {
      catalogRef = entry.id
      name = name || entry.name
      unit = unit ?? entry.unit
      if (low === null && high === null) {
        low = entry.reference_low
        high = entry.reference_high
      }
    }
  }
  if (!name) return { error: 'Choose a marker or type its name.' }

  const { count } = await supabase.from('lab_markers').select('id', { count: 'exact', head: true }).eq('report_id', reportId)
  const { error } = await supabase.from('lab_markers').insert({
    report_id: reportId,
    // set by the database from the report; sent only to satisfy the type
    client_id: '00000000-0000-0000-0000-000000000000',
    catalog_id: catalogRef,
    marker: name,
    value: parsed.value,
    unit,
    reference_low: low,
    reference_high: high,
    coach_note: strOrNull(data, 'coach_note'),
    position: (count ?? 0) * 10,
  })
  if (error) {
    if (error.code === '23505') return { error: `${name} is already on this report.` }
    return fail(error)
  }
  refresh()
  return { ok: `${name} added.` }
}

export async function updateLabMarker(_: FormState, data: FormData): Promise<FormState> {
  const { supabase } = await requireStaff()
  const id = str(data, 'marker_id')
  if (!UUID.test(id)) return { error: 'Marker not found.' }
  const parsed = readMarker(data)
  if ('error' in parsed) return { error: parsed.error }
  const { data: rows, error } = await supabase
    .from('lab_markers')
    .update({ value: parsed.value, unit: strOrNull(data, 'unit'), reference_low: parsed.low, reference_high: parsed.high, coach_note: strOrNull(data, 'coach_note') })
    .eq('id', id)
    .select('id')
  if (error) return fail(error)
  if (!rows?.length) return { error: 'Marker not found.' }
  refresh()
  return { ok: 'Saved.' }
}

export async function deleteLabMarker(data: FormData) {
  const { supabase } = await requireStaff()
  const id = str(data, 'marker_id')
  if (!UUID.test(id)) return
  await supabase.from('lab_markers').delete().eq('id', id)
  refresh()
}

/** Tells the client new results are posted. The email carries no values. */
export async function notifyLabsPosted(_: FormState, data: FormData): Promise<FormState> {
  const { supabase } = await requireStaff()
  const clientId = str(data, 'client_id')
  if (!UUID.test(clientId)) return { error: 'Client not found.' }
  const { data: client } = await supabase.from('clients').select('full_name, email, profile_id').eq('id', clientId).maybeSingle()
  if (!client) return { error: 'Client not found.' }
  if (!client.email || !client.profile_id) return { error: 'This client has not been invited to the portal yet.' }
  const [subject, message] = emails.labsPosted(client.full_name.split(/\s+/)[0])
  const sent = await sendPortalEmail(client.email, subject, message)
  return sent ? { ok: 'The client has been notified.' } : { error: 'The email could not be sent.' }
}

/* ------------------------------ Goals ------------------------------ */

const GOAL_STATUSES = ['active', 'achieved', 'paused', 'dropped']

export async function saveGoal(_: FormState, data: FormData): Promise<FormState> {
  const { supabase } = await requireStaff()
  const clientId = str(data, 'client_id')
  const goalId = str(data, 'goal_id')
  if (!UUID.test(clientId)) return { error: 'Client not found.' }
  const title = str(data, 'title')
  if (!title) return { error: 'Give the goal a title.' }
  const start = numOrNull(data, 'start_value')
  const target = numOrNull(data, 'target_value')
  const current = numOrNull(data, 'current_value')
  if ([start, target, current].some((n) => Number.isNaN(n))) return { error: 'Start, target and current must be numbers.' }
  const due = dateOrNull(data, 'due_date')
  if (due === 'invalid') return { error: 'The due date is not a valid date.' }
  const status = str(data, 'status') || 'active'
  if (!GOAL_STATUSES.includes(status)) return { error: 'Choose a status.' }

  const row = {
    title,
    description: strOrNull(data, 'description'),
    unit: strOrNull(data, 'unit'),
    start_value: start,
    target_value: target,
    current_value: current,
    due_date: due,
    status,
  }
  if (UUID.test(goalId)) {
    const { data: rows, error } = await supabase.from('goals').update(row).eq('id', goalId).select('id')
    if (error) return fail(error)
    if (!rows?.length) return { error: 'Goal not found.' }
  } else {
    const { error } = await supabase.from('goals').insert({ client_id: clientId, ...row })
    if (error) return fail(error)
  }
  refresh()
  return { ok: UUID.test(goalId) ? 'Saved.' : 'Goal added.' }
}

export async function deleteGoal(data: FormData) {
  const { supabase } = await requireStaff()
  const id = str(data, 'goal_id')
  if (!UUID.test(id)) return
  await supabase.from('goals').delete().eq('id', id)
  refresh()
}

/* ---------------------------- Check-ins ---------------------------- */

export async function reviewCheckin(_: FormState, data: FormData): Promise<FormState> {
  const { supabase } = await requireStaff()
  const id = str(data, 'checkin_id')
  if (!UUID.test(id)) return { error: 'Check-in not found.' }
  const reply = strOrNull(data, 'coach_reply')
  const markReviewed = bool(data, 'reviewed')

  const { data: before } = await supabase.from('checkins').select('client_id, coach_reply, reviewed_at').eq('id', id).maybeSingle()
  if (!before) return { error: 'Check-in not found.' }

  const { error } = await supabase
    .from('checkins')
    .update({ coach_reply: reply, ...(markReviewed && !before.reviewed_at ? { reviewed_at: new Date().toISOString() } : {}) })
    .eq('id', id)
  if (error) return fail(error)

  // Tell the client a reply is waiting. Never what it says.
  if (reply && reply !== before.coach_reply) {
    const { data: client } = await supabase.from('clients').select('full_name, email, profile_id').eq('id', before.client_id).maybeSingle()
    if (client?.email && client.profile_id) {
      const [subject, message] = emails.coachReplied(client.full_name.split(/\s+/)[0])
      await sendPortalEmail(client.email, subject, message)
    }
  }
  refresh()
  return { ok: markReviewed ? 'Saved and marked reviewed.' : 'Saved.' }
}

/* ---------------------------- Protocols ---------------------------- */

export async function saveProtocolItem(_: FormState, data: FormData): Promise<FormState> {
  const { supabase } = await requireStaff()
  const clientId = str(data, 'client_id')
  const itemId = str(data, 'item_id')
  if (!UUID.test(clientId)) return { error: 'Client not found.' }
  const kind = str(data, 'kind')
  if (!['supplement', 'lifestyle'].includes(kind)) return { error: 'Choose a kind.' }
  const name = str(data, 'name')
  if (!name) return { error: 'Enter a name.' }
  const position = intOrNull(data, 'position')

  const row = {
    kind,
    name,
    dose: kind === 'supplement' ? strOrNull(data, 'dose') : null,
    timing: strOrNull(data, 'timing'),
    notes: strOrNull(data, 'notes'),
    active: itemId ? bool(data, 'active') : true,
    ...(position !== null && !Number.isNaN(position) ? { position } : {}),
  }
  if (UUID.test(itemId)) {
    const { data: rows, error } = await supabase.from('protocols').update(row).eq('id', itemId).select('id')
    if (error) return fail(error)
    if (!rows?.length) return { error: 'Item not found.' }
  } else {
    const { count } = await supabase.from('protocols').select('id', { count: 'exact', head: true }).eq('client_id', clientId).eq('kind', kind)
    const { error } = await supabase.from('protocols').insert({ client_id: clientId, ...row, position: (count ?? 0) * 10 })
    if (error) return fail(error)
  }
  refresh()
  return { ok: UUID.test(itemId) ? 'Saved.' : 'Added.' }
}

export async function deleteProtocolItem(data: FormData) {
  const { supabase } = await requireStaff()
  const id = str(data, 'item_id')
  if (!UUID.test(id)) return
  await supabase.from('protocols').delete().eq('id', id)
  refresh()
}

/* ------------------- Owner only: portal access ------------------- */

/** Adds an admin to the allowlist. The database lets only the owner do this. */
export async function addAdmin(_: FormState, data: FormData): Promise<FormState> {
  const { supabase, isOwner } = await requireStaff()
  if (!isOwner) return { error: 'You do not have access to do that.' }
  const email = str(data, 'email').toLowerCase()
  const name = str(data, 'display_name')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name) return { error: 'Enter a name and a valid email.' }
  const { error } = await supabase.from('staff_allowlist').insert({ email, display_name: name, role: 'coach' })
  if (error) return fail(error)
  refresh()
  return { ok: `${name} can now set a password from the sign-in page.` }
}
