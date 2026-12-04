'use server'

import { revalidatePath } from 'next/cache'
import { requireStaff } from '@/lib/portal/auth'
import { UUID, bool, centsOrNull, fail, intOrNull, numOrNull, str, strOrNull } from '@/lib/portal/form'
import type { FormState } from '@/components/portal/forms'

const refresh = () => revalidatePath('/portal/admin', 'layout')

/* ------------------------- Marker catalog ------------------------- */

export async function saveCatalogMarker(_: FormState, data: FormData): Promise<FormState> {
  const { supabase } = await requireStaff()
  const id = str(data, 'marker_id')
  const name = str(data, 'name')
  if (!name) return { error: 'Give the marker a name.' }
  const low = numOrNull(data, 'reference_low')
  const high = numOrNull(data, 'reference_high')
  if (Number.isNaN(low) || Number.isNaN(high)) return { error: 'The range must be numbers.' }
  if (low !== null && high !== null && low > high) return { error: 'The low end of the range is above the high end.' }
  const position = intOrNull(data, 'position')
  const row = {
    name,
    unit: strOrNull(data, 'unit'),
    reference_low: low,
    reference_high: high,
    category: strOrNull(data, 'category'),
    position: position === null || Number.isNaN(position) ? 0 : position,
    active: id ? bool(data, 'active') : true,
  }
  const { error } = UUID.test(id) ? await supabase.from('marker_catalog').update(row).eq('id', id) : await supabase.from('marker_catalog').insert(row)
  if (error) return fail(error)
  refresh()
  return { ok: UUID.test(id) ? 'Saved.' : `${name} added.` }
}

export async function deleteCatalogMarker(data: FormData) {
  const { supabase } = await requireStaff()
  const id = str(data, 'marker_id')
  if (!UUID.test(id)) return
  await supabase.from('marker_catalog').delete().eq('id', id)
  refresh()
}

/* --------------------------- Agreement ---------------------------- */

/** Saves the draft of the agreement, creating it if there is none. */
export async function saveContractDraft(_: FormState, data: FormData): Promise<FormState> {
  const { supabase } = await requireStaff()
  const id = str(data, 'contract_id')
  const title = str(data, 'title') || 'Client agreement'
  const body = String(data.get('body') ?? '').trim()
  if (body.length < 20) return { error: 'Write the agreement text first.' }
  const publish = str(data, 'intent') === 'publish'

  if (UUID.test(id)) {
    const { error } = await supabase.from('contract_versions').update({ title, body, status: publish ? 'published' : 'draft' }).eq('id', id).eq('status', 'draft')
    if (error) return fail(error)
  } else {
    const { error } = await supabase.from('contract_versions').insert({ title, body, status: publish ? 'published' : 'draft', version: 0 })
    if (error) return fail(error)
  }
  refresh()
  return { ok: publish ? 'Published. New clients sign this version from now on.' : 'Draft saved. Clients still see the last published version.' }
}

export async function deleteContractDraft(data: FormData) {
  const { supabase } = await requireStaff()
  const id = str(data, 'contract_id')
  if (!UUID.test(id)) return
  await supabase.from('contract_versions').delete().eq('id', id).eq('status', 'draft')
  refresh()
}

/* ----------------------- Intake questions ------------------------- */

const KINDS = ['short_text', 'long_text', 'number', 'yes_no', 'single_choice', 'date']

export async function saveIntakeQuestion(_: FormState, data: FormData): Promise<FormState> {
  const { supabase } = await requireStaff()
  const id = str(data, 'question_id')
  const prompt = str(data, 'prompt')
  const kind = str(data, 'kind')
  if (!prompt) return { error: 'Write the question.' }
  if (!KINDS.includes(kind)) return { error: 'Choose an answer type.' }
  const options = String(data.get('options') ?? '')
    .split(/\r?\n/)
    .map((o) => o.trim())
    .filter(Boolean)
    .slice(0, 20)
  if (kind === 'single_choice' && options.length < 2) return { error: 'A choice question needs at least two choices, one per line.' }
  const position = intOrNull(data, 'position')
  const row = {
    prompt,
    help_text: strOrNull(data, 'help_text'),
    kind,
    options: kind === 'single_choice' ? options : [],
    required: bool(data, 'required'),
    position: position === null || Number.isNaN(position) ? 0 : position,
    active: id ? bool(data, 'active') : true,
  }
  const { error } = UUID.test(id) ? await supabase.from('intake_questions').update(row).eq('id', id) : await supabase.from('intake_questions').insert(row)
  if (error) return fail(error)
  refresh()
  return { ok: UUID.test(id) ? 'Saved.' : 'Question added.' }
}

export async function deleteIntakeQuestion(data: FormData) {
  const { supabase } = await requireStaff()
  const id = str(data, 'question_id')
  if (!UUID.test(id)) return
  await supabase.from('intake_questions').delete().eq('id', id)
  refresh()
}

/* ------------------------- Plan templates ------------------------- */

const PLAN_TYPES = ['monthly_subscription', 'session_pack', 'per_session']

export async function savePlanTemplate(_: FormState, data: FormData): Promise<FormState> {
  const { supabase } = await requireStaff()
  const id = str(data, 'template_id')
  const name = str(data, 'name')
  const type = str(data, 'plan_type')
  if (!name) return { error: 'Give the template a name.' }
  if (!PLAN_TYPES.includes(type)) return { error: 'Choose a plan type.' }
  const amount = centsOrNull(data, 'amount')
  if (Number.isNaN(amount)) return { error: 'Enter the amount as dollars, like 315 or 315.50.' }
  const sessions = intOrNull(data, 'sessions_included')
  if (Number.isNaN(sessions) || (sessions !== null && sessions < 1)) return { error: 'Sessions must be a whole number.' }
  if (type === 'session_pack' && sessions === null) return { error: 'Say how many sessions are in the pack.' }
  const row = {
    name,
    type,
    amount_cents: amount,
    billing_interval: type === 'monthly_subscription' ? 'month' : null,
    sessions_included: type === 'session_pack' ? sessions : null,
  }
  const { error } = UUID.test(id) ? await supabase.from('plan_templates').update(row).eq('id', id) : await supabase.from('plan_templates').insert(row)
  if (error) return fail(error)
  refresh()
  return { ok: UUID.test(id) ? 'Saved.' : 'Template added.' }
}

export async function deletePlanTemplate(data: FormData) {
  const { supabase } = await requireStaff()
  const id = str(data, 'template_id')
  if (!UUID.test(id)) return
  await supabase.from('plan_templates').delete().eq('id', id)
  refresh()
}
