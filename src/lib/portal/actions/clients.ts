'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireStaff } from '@/lib/portal/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { confirmUrl, emails, sendPortalEmail } from '@/lib/portal/email'
import { EMAIL, UUID, centsOrNull, dateOrNull, fail, intOrNull, str, strOrNull } from '@/lib/portal/form'
import type { FormState } from '@/components/portal/forms'

const STATUSES = ['lead', 'onboarding', 'active', 'paused', 'ended']
const PLAN_TYPES = ['monthly_subscription', 'session_pack', 'per_session']

const refresh = () => revalidatePath('/portal/admin', 'layout')

interface PlanInput {
  type: string
  amount_cents: number | null
  billing_interval: string | null
  sessions_included: number | null
  first_charge_date: string | null
}

/** Reads and checks the plan fields shared by "add client" and the billing tab. */
function readPlan(data: FormData): { error: string } | { plan: PlanInput } {
  const type = str(data, 'plan_type')
  if (!PLAN_TYPES.includes(type)) return { error: 'Choose a plan type.' }
  const amount = centsOrNull(data, 'amount')
  if (Number.isNaN(amount)) return { error: 'Enter the amount in dollars, for example 315 or 315.50.' }
  const sessions = intOrNull(data, 'sessions_included')
  if (Number.isNaN(sessions) || (sessions !== null && sessions < 1)) return { error: 'Sessions must be a whole number.' }
  const firstCharge = dateOrNull(data, 'first_charge_date')
  if (firstCharge === 'invalid') return { error: 'The first charge date is not a valid date.' }
  return {
    plan: {
      type,
      amount_cents: amount,
      billing_interval: type === 'monthly_subscription' ? 'month' : null,
      sessions_included: type === 'session_pack' ? sessions : null,
      first_charge_date: type === 'monthly_subscription' ? firstCharge : null,
    },
  }
}

export async function createClientRecord(_: FormState, data: FormData): Promise<FormState> {
  const { supabase, profile, isOwner } = await requireStaff()

  const fullName = str(data, 'full_name')
  const email = str(data, 'email').toLowerCase()
  if (!fullName) return { error: 'Enter the client’s name.' }
  if (email && !EMAIL.test(email)) return { error: 'That email address is not valid.' }
  const status = str(data, 'status') || 'lead'
  if (!STATUSES.includes(status)) return { error: 'Choose a status.' }
  const startDate = dateOrNull(data, 'start_date')
  if (startDate === 'invalid') return { error: 'The start date is not a valid date.' }

  // Only the owner may choose a coach. For a coach the database sets it to themselves.
  let coachId = profile.id
  if (isOwner) {
    const chosen = str(data, 'coach_id')
    if (chosen && UUID.test(chosen)) coachId = chosen
  }

  // A plan template, if one was picked, fills the plan. Typed values win.
  let planInput = readPlan(data)
  const templateId = str(data, 'template_id')
  if (templateId && UUID.test(templateId)) {
    const { data: template } = await supabase.from('plan_templates').select('*').eq('id', templateId).maybeSingle()
    if (template) {
      planInput = {
        plan: {
          type: template.type,
          amount_cents: template.amount_cents,
          billing_interval: template.billing_interval,
          sessions_included: template.sessions_included,
          first_charge_date: 'plan' in planInput ? planInput.plan.first_charge_date : null,
        },
      }
    }
  }
  const hasPlan = Boolean(str(data, 'plan_type') || templateId)
  if (hasPlan && 'error' in planInput) return { error: planInput.error }

  const { data: created, error } = await supabase
    .from('clients')
    .insert({ full_name: fullName, email: email || null, phone: strOrNull(data, 'phone'), status, start_date: startDate, coach_id: coachId })
    .select('id')
    .single()
  if (error || !created) {
    if (error?.code === '23505') return { error: 'A client with that email already exists.' }
    return fail(error)
  }

  if (hasPlan && 'plan' in planInput) {
    const { error: planError } = await supabase.from('plans').insert({ client_id: created.id, ...planInput.plan })
    if (planError) {
      refresh()
      redirect(`/portal/admin/clients/${created.id}/billing?notice=plan`)
    }
  }

  refresh()
  redirect(`/portal/admin/clients/${created.id}`)
}

export async function updateClientRecord(_: FormState, data: FormData): Promise<FormState> {
  const { supabase } = await requireStaff()
  const id = str(data, 'client_id')
  if (!UUID.test(id)) return { error: 'Client not found.' }

  const fullName = str(data, 'full_name')
  const email = str(data, 'email').toLowerCase()
  if (!fullName) return { error: 'Enter the client’s name.' }
  if (email && !EMAIL.test(email)) return { error: 'That email address is not valid.' }
  const status = str(data, 'status')
  if (!STATUSES.includes(status)) return { error: 'Choose a status.' }
  const startDate = dateOrNull(data, 'start_date')
  if (startDate === 'invalid') return { error: 'The start date is not a valid date.' }
  const checkinDay = intOrNull(data, 'checkin_day')
  if (checkinDay === null || Number.isNaN(checkinDay) || checkinDay < 0 || checkinDay > 6) return { error: 'Choose a check-in day.' }

  const { data: rows, error } = await supabase
    .from('clients')
    .update({
      full_name: fullName,
      email: email || null,
      phone: strOrNull(data, 'phone'),
      status,
      start_date: startDate,
      glide_username: strOrNull(data, 'glide_username'),
      checkin_day: checkinDay,
      notes: strOrNull(data, 'notes'),
    })
    .eq('id', id)
    .select('id')
  if (error) {
    if (error.code === '23505') return { error: 'Another client already uses that email.' }
    return fail(error)
  }
  if (!rows?.length) return { error: 'Client not found.' }
  refresh()
  return { ok: 'Saved.' }
}

/**
 * Reassigning a client. The form is only rendered for the owner, and the
 * database refuses it for anyone else (clients_guard), whatever is posted.
 */
export async function reassignCoach(_: FormState, data: FormData): Promise<FormState> {
  const { supabase, isOwner } = await requireStaff()
  if (!isOwner) return { error: 'You do not have access to do that.' }
  const id = str(data, 'client_id')
  const coachId = str(data, 'coach_id')
  if (!UUID.test(id) || !UUID.test(coachId)) return { error: 'Choose a coach.' }
  const { data: rows, error } = await supabase.from('clients').update({ coach_id: coachId }).eq('id', id).select('id')
  if (error) return fail(error)
  if (!rows?.length) return { error: 'Client not found.' }
  refresh()
  return { ok: 'Reassigned.' }
}

export async function deleteClientRecord(data: FormData) {
  const { supabase, isOwner } = await requireStaff()
  const id = str(data, 'client_id')
  if (!isOwner || !UUID.test(id)) return
  // A client with billing history is ended, not deleted: Stripe still knows them.
  const { data: plans } = await supabase.from('plans').select('id').eq('client_id', id).neq('status', 'draft').limit(1)
  if (plans?.length) return
  await supabase.from('clients').delete().eq('id', id)
  refresh()
  redirect('/portal/admin/clients')
}

/**
 * Sends (or re-sends) a client's invitation. The admin's own session proves
 * they may act on this client (row level security on the read below); only
 * then is the service client used to create the one-time link.
 */
export async function inviteClient(_: FormState, data: FormData): Promise<FormState> {
  const { supabase } = await requireStaff()
  const id = str(data, 'client_id')
  if (!UUID.test(id)) return { error: 'Client not found.' }

  const { data: client } = await supabase.from('clients').select('id, full_name, email, status').eq('id', id).maybeSingle()
  if (!client) return { error: 'Client not found.' }
  if (!client.email) return { error: 'Add the client’s email address first, then send the invite.' }

  let admin
  try {
    admin = createAdminClient()
  } catch {
    return { error: 'The portal is not fully connected yet (server key missing).' }
  }

  const { data: staff } = await admin.from('staff_allowlist').select('email').eq('email', client.email).maybeSingle()
  if (staff) return { error: 'That email belongs to an admin account. Use a different address for the client.' }

  let type: 'invite' | 'recovery' = 'invite'
  let link = await admin.auth.admin.generateLink({ type: 'invite', email: client.email })
  if (link.error || !link.data?.properties?.hashed_token) {
    // They already have a login (invited before): send a fresh set-password link instead.
    type = 'recovery'
    link = await admin.auth.admin.generateLink({ type: 'recovery', email: client.email })
  }
  const token = link.data?.properties?.hashed_token
  const userId = link.data?.user?.id
  if (link.error || !token || !userId) return { error: 'The invite could not be created. Try again.' }

  // The database trigger links the login to the client. Make sure it did.
  const { data: fresh } = await admin.from('clients').select('profile_id, coach_id').eq('id', id).single()
  if (fresh && !fresh.profile_id) {
    const { data: existing } = await admin.from('profiles').select('id, role').eq('id', userId).maybeSingle()
    if (existing && existing.role !== 'client') return { error: 'That email belongs to an admin account.' }
    if (!existing) {
      const { error: profileError } = await admin
        .from('profiles')
        .insert({ id: userId, role: 'client', display_name: client.full_name, email: client.email, coach_id: fresh.coach_id })
      if (profileError) return { error: 'The invite could not be linked to this client.' }
    }
    const { error: linkError } = await admin.from('clients').update({ profile_id: userId }).eq('id', id)
    if (linkError) return { error: 'That email is already linked to another client.' }
    await admin.from('onboarding').upsert({ client_id: id }, { onConflict: 'client_id', ignoreDuplicates: true })
  } else if (fresh?.profile_id && fresh.profile_id !== userId) {
    return { error: 'That email is linked to a different login. Check the address.' }
  }

  await admin
    .from('clients')
    .update({ invited_at: new Date().toISOString(), status: client.status === 'lead' ? 'onboarding' : client.status })
    .eq('id', id)

  const [subject, message] = emails.invite(client.full_name.split(/\s+/)[0] || client.full_name, confirmUrl(token, type))
  const sent = await sendPortalEmail(client.email, subject, message)
  refresh()
  if (!sent) return { error: 'The invite was created but the email could not be sent. Check the email settings and send it again.' }
  return { ok: `Invite sent to ${client.email}.` }
}

export async function addNote(_: FormState, data: FormData): Promise<FormState> {
  const { supabase, profile } = await requireStaff()
  const id = str(data, 'client_id')
  const body = str(data, 'body')
  if (!UUID.test(id)) return { error: 'Client not found.' }
  if (!body) return { error: 'Write the note first.' }
  const { error } = await supabase.from('client_notes').insert({ client_id: id, author_id: profile.id, body })
  if (error) return fail(error)
  refresh()
  return { ok: 'Note added.' }
}

export async function deleteNote(data: FormData) {
  const { supabase } = await requireStaff()
  const id = str(data, 'note_id')
  if (!UUID.test(id)) return
  await supabase.from('client_notes').delete().eq('id', id)
  refresh()
}

/** Saves the plan while it is still a draft (nothing in Stripe yet). */
export async function savePlan(_: FormState, data: FormData): Promise<FormState> {
  const { supabase } = await requireStaff()
  const clientId = str(data, 'client_id')
  if (!UUID.test(clientId)) return { error: 'Client not found.' }
  const parsed = readPlan(data)
  if ('error' in parsed) return { error: parsed.error }

  const { data: current } = await supabase
    .from('plans')
    .select('id, status')
    .eq('client_id', clientId)
    .in('status', ['draft', 'pending', 'active', 'past_due'])
    .maybeSingle()

  if (current && current.status !== 'draft') {
    return { error: 'This plan is already in billing. End it first, then set up the new plan.' }
  }

  const { error } = current
    ? await supabase.from('plans').update(parsed.plan).eq('id', current.id)
    : await supabase.from('plans').insert({ client_id: clientId, ...parsed.plan })
  if (error) return fail(error)
  refresh()
  return { ok: 'Plan saved.' }
}
