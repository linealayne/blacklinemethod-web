'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireStaff } from '@/lib/portal/auth'
import { UUID, fail, str, strOrNull } from '@/lib/portal/form'
import { cleanContent, emptyWeek } from '@/lib/portal/meals'
import type { Json } from '@/lib/supabase/database.types'
import type { FormState } from '@/components/portal/forms'

const refresh = () => revalidatePath('/portal/admin', 'layout')
const STATUSES = ['draft', 'active', 'archived']

/** Starts a new plan: blank, or copied from a template. Client plan or template. */
export async function createMealPlan(_: FormState, data: FormData): Promise<FormState> {
  const { supabase, profile } = await requireStaff()
  const clientId = str(data, 'client_id')
  const templateId = str(data, 'template_id')
  const forClient = UUID.test(clientId)
  let title = str(data, 'title')
  let content: NonNullable<Json> = emptyWeek() as unknown as NonNullable<Json>
  let note: string | null = null

  if (UUID.test(templateId)) {
    const { data: template } = await supabase.from('meal_plans').select('title, content, coach_note, kind').eq('id', templateId).eq('is_template', true).maybeSingle()
    if (!template) return { error: 'Template not found.' }
    title = title || template.title
    content = template.content ?? content
    note = template.coach_note
  }
  if (!title) return { error: 'Give the plan a title.' }

  const { data: created, error } = await supabase
    .from('meal_plans')
    .insert({ client_id: forClient ? clientId : null, owner_id: profile.id, is_template: !forClient, title, kind: 'structured', content, coach_note: note, status: 'draft' })
    .select('id')
    .single()
  if (error || !created) return fail(error)
  refresh()
  redirect(forClient ? `/portal/admin/clients/${clientId}/meal-plan/${created.id}` : `/portal/admin/meal-plans/${created.id}`)
}

export async function saveMealPlan(_: FormState, data: FormData): Promise<FormState> {
  const { supabase } = await requireStaff()
  const id = str(data, 'plan_id')
  if (!UUID.test(id)) return { error: 'Plan not found.' }
  const title = str(data, 'title')
  if (!title) return { error: 'Give the plan a title.' }
  const status = str(data, 'status') || 'draft'
  if (!STATUSES.includes(status)) return { error: 'Choose a status.' }

  const { data: plan } = await supabase.from('meal_plans').select('id, client_id, is_template, kind').eq('id', id).maybeSingle()
  if (!plan) return { error: 'Plan not found.' }

  let content: NonNullable<Json> | undefined
  if (plan.kind === 'structured') {
    try {
      content = cleanContent(JSON.parse(String(data.get('content') ?? '{}'))) as unknown as NonNullable<Json>
    } catch {
      return { error: 'The plan could not be read. Reload the page and try again.' }
    }
  }

  // A client has one active plan: activating this one archives the others.
  if (!plan.is_template && status === 'active' && plan.client_id) {
    await supabase.from('meal_plans').update({ status: 'archived' }).eq('client_id', plan.client_id).eq('status', 'active').neq('id', id)
  }

  const { error } = await supabase
    .from('meal_plans')
    .update({ title, coach_note: strOrNull(data, 'coach_note'), status: plan.is_template ? 'draft' : status, ...(content !== undefined ? { content } : {}) })
    .eq('id', id)
  if (error) return fail(error)
  refresh()
  return { ok: plan.is_template ? 'Template saved.' : status === 'active' ? 'Saved. The client can see this plan.' : 'Saved.' }
}

/** Saves an uploaded PDF as a client's meal plan. */
export async function addMealPlanPdf(_: FormState, data: FormData): Promise<FormState> {
  const { supabase, profile } = await requireStaff()
  const clientId = str(data, 'client_id')
  if (!UUID.test(clientId)) return { error: 'Client not found.' }
  const title = str(data, 'title')
  const path = str(data, 'file_path')
  if (!title) return { error: 'Give the plan a title.' }
  if (!path) return { error: 'Choose the PDF first and wait for it to upload.' }
  if (!path.startsWith(`meal-plans/${clientId}/`)) return { error: 'That file does not belong to this client.' }
  const activate = str(data, 'status') === 'active'

  if (activate) await supabase.from('meal_plans').update({ status: 'archived' }).eq('client_id', clientId).eq('status', 'active')
  const { error } = await supabase.from('meal_plans').insert({
    client_id: clientId,
    owner_id: profile.id,
    is_template: false,
    title,
    kind: 'pdf',
    pdf_path: path,
    pdf_name: strOrNull(data, 'file_name'),
    status: activate ? 'active' : 'draft',
  })
  if (error) return fail(error)
  refresh()
  return { ok: activate ? 'Uploaded. The client can see this plan.' : 'Uploaded as a draft.' }
}

/** Copies a client's plan into the admin's own templates. */
export async function saveAsTemplate(data: FormData) {
  const { supabase, profile } = await requireStaff()
  const id = str(data, 'plan_id')
  if (!UUID.test(id)) return
  const { data: plan } = await supabase.from('meal_plans').select('title, content, coach_note, kind').eq('id', id).maybeSingle()
  if (!plan || plan.kind !== 'structured') return
  const { data: created } = await supabase
    .from('meal_plans')
    .insert({ client_id: null, owner_id: profile.id, is_template: true, title: `${plan.title} (template)`, kind: 'structured', content: plan.content ?? { days: [] }, coach_note: plan.coach_note, status: 'draft' })
    .select('id')
    .single()
  refresh()
  if (created) redirect(`/portal/admin/meal-plans/${created.id}`)
}

export async function deleteMealPlan(data: FormData) {
  const { supabase } = await requireStaff()
  const id = str(data, 'plan_id')
  if (!UUID.test(id)) return
  const { data: plan } = await supabase.from('meal_plans').select('client_id, is_template, pdf_path').eq('id', id).maybeSingle()
  if (!plan) return
  await supabase.from('meal_plans').delete().eq('id', id)
  if (plan.pdf_path) await supabase.storage.from('documents').remove([plan.pdf_path])
  refresh()
  redirect(plan.is_template || !plan.client_id ? '/portal/admin/meal-plans' : `/portal/admin/clients/${plan.client_id}/meal-plan`)
}
