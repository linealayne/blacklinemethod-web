'use server'

import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireClient } from '@/lib/portal/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { customerPortalUrl, startPaymentCheckout, startPlanCheckout } from '@/lib/portal/billing'
import { finishIfNothingDue } from '@/lib/portal/onboarding'
import { emails, sendPortalEmail } from '@/lib/portal/email'
import { later } from '@/lib/portal/later'
import { UUID, bool, fail, intOrNull, numOrNull, str } from '@/lib/portal/form'
import { weekStart } from '@/lib/portal/format'
import { BillingError } from '@/lib/stripe/server'
import type { FormState } from '@/components/portal/forms'

/**
 * Everything a client can do. Who the client is comes from their session
 * (the my_client() database function), never from the form. Onboarding and
 * payments are written with the service client, because the browser has no
 * write access to those tables at all.
 */
const refresh = () => revalidatePath('/portal', 'layout')

/* ---------------------------- Onboarding ---------------------------- */

export async function beginOnboarding() {
  const { client, onboarding, supabase } = await requireClient({ onboarded: false })
  if (onboarding?.step === 'welcome') {
    const { count } = await supabase.from('intake_questions').select('id', { count: 'exact', head: true }).eq('active', true)
    await createAdminClient().from('onboarding').update({ step: count ? 'intake' : 'contract' }).eq('client_id', client.id).eq('step', 'welcome')
  }
  refresh()
  redirect('/portal/onboarding')
}

export async function submitIntake(_: FormState, data: FormData): Promise<FormState> {
  const { client, onboarding, supabase } = await requireClient({ onboarded: false })
  if (onboarding?.step !== 'intake') redirect('/portal/onboarding')
  const { data: questions } = await supabase.from('intake_questions').select('id, prompt, kind, options, required').eq('active', true).order('position').order('created_at')

  const answers: { prompt: string; answer: string }[] = []
  for (const q of questions ?? []) {
    let answer = String(data.get(`q_${q.id}`) ?? '').trim().slice(0, 4000)
    if (q.kind === 'yes_no' && answer && !['Yes', 'No'].includes(answer)) answer = ''
    if (q.kind === 'single_choice' && answer && !(Array.isArray(q.options) ? q.options.map(String) : []).includes(answer)) answer = ''
    if (q.kind === 'number' && answer && !Number.isFinite(Number(answer.replace(/,/g, '')))) return { error: `“${q.prompt}” needs a number.` }
    if (q.required && !answer) return { error: `Please answer: ${q.prompt}` }
    // The question's wording is saved with the answer, as it was asked.
    answers.push({ prompt: q.prompt, answer })
  }

  const { error } = await createAdminClient().from('onboarding').update({ intake_answers: answers, intake_submitted_at: new Date().toISOString(), step: 'contract' }).eq('client_id', client.id).eq('step', 'intake')
  if (error) return fail(error)
  refresh()
  redirect('/portal/onboarding')
}

const IP = /^(?:\d{1,3}(?:\.\d{1,3}){3}|[0-9a-f:]+)$/i

export async function signAgreement(_: FormState, data: FormData): Promise<FormState> {
  const { client, onboarding, supabase } = await requireClient({ onboarded: false })
  if (onboarding?.step !== 'contract') redirect('/portal/onboarding')
  const name = str(data, 'signed_name')
  if (name.length < 3 || !/\s/.test(name)) return { error: 'Type your full legal name, first and last.' }
  if (!bool(data, 'agree')) return { error: 'Tick the box to confirm you have read and agree to the agreement.' }

  // The version they were shown, checked again as still the current one.
  const { data: latest } = await supabase.from('contract_versions').select('id, version').eq('status', 'published').order('version', { ascending: false }).limit(1).maybeSingle()
  if (!latest) return { error: 'The agreement is not ready yet. Please try again later.' }
  if (str(data, 'contract_id') !== latest.id) return { error: 'The agreement was updated while you were reading. Reload the page, read the new version, and sign again.' }

  // Recorded by the server, never taken from the form.
  const head = headers()
  const raw = (head.get('x-real-ip') ?? head.get('x-forwarded-for')?.split(',')[0] ?? '').trim()
  const { error } = await createAdminClient()
    .from('onboarding')
    .update({
      contract_version_id: latest.id,
      contract_version: latest.version,
      signed_name: name.slice(0, 200),
      signed_at: new Date().toISOString(),
      signed_ip: IP.test(raw) ? raw : null,
      signed_user_agent: (head.get('user-agent') ?? '').slice(0, 400) || null,
      step: 'payment',
    })
    .eq('client_id', client.id)
    .eq('step', 'contract')
  if (error) return fail(error)
  await finishIfNothingDue(client.id)
  refresh()
  redirect('/portal/onboarding')
}

/** Opens Stripe Checkout for the plan. The price is read from the plan on the server. */
export async function startPlanPayment(_: FormState, data: FormData): Promise<FormState> {
  const from = str(data, 'from') === 'billing' ? 'billing' : 'onboarding'
  const { client, onboarding } = await requireClient({ onboarded: false })
  if (from === 'onboarding' && onboarding?.step !== 'payment') redirect('/portal/onboarding')
  if (from === 'billing' && onboarding?.step !== 'done') redirect('/portal/onboarding')
  let url: string
  try {
    url = await startPlanCheckout(client.id, from)
  } catch (error) {
    if (error instanceof BillingError) return { error: error.message }
    console.error('[billing] checkout failed', error instanceof Error ? error.message : '')
    return { error: 'Checkout could not be opened. Try again in a moment.' }
  }
  redirect(url)
}

/** Opens Checkout for one payment the coach has requested. */
export async function payRequest(_: FormState, data: FormData): Promise<FormState> {
  const { client } = await requireClient()
  const id = str(data, 'payment_id')
  if (!UUID.test(id)) return { error: 'That payment is no longer waiting.' }
  let url: string
  try {
    url = await startPaymentCheckout(client.id, id)
  } catch (error) {
    if (error instanceof BillingError) return { error: error.message }
    console.error('[billing] checkout failed', error instanceof Error ? error.message : '')
    return { error: 'Checkout could not be opened. Try again in a moment.' }
  }
  redirect(url)
}

/** Sends the client to their own Stripe Customer Portal: card and invoices. */
export async function manageBilling(_: FormState, __: FormData): Promise<FormState> {
  const { client } = await requireClient()
  let url: string
  try {
    url = await customerPortalUrl(client.id)
  } catch (error) {
    if (error instanceof BillingError) return { error: error.message }
    console.error('[billing] portal failed', error instanceof Error ? error.message : '')
    return { error: 'Billing could not be opened. Try again in a moment.' }
  }
  redirect(url)
}

/* ----------------------------- Check-ins ----------------------------- */

const score = (data: FormData, key: string) => {
  const n = intOrNull(data, key)
  return n === null ? null : Number.isNaN(n) || n < 1 || n > 10 ? NaN : n
}

export async function submitCheckin(_: FormState, data: FormData): Promise<FormState> {
  const { client, supabase } = await requireClient()
  const weight = numOrNull(data, 'weight')
  const sleep = numOrNull(data, 'sleep_hours')
  const energy = score(data, 'energy')
  const stress = score(data, 'stress')
  const adherence = score(data, 'adherence')
  if (Number.isNaN(weight) || (weight !== null && (weight < 50 || weight > 700))) return { error: 'Enter your weight in pounds.' }
  if (Number.isNaN(sleep) || (sleep !== null && (sleep < 0 || sleep > 24))) return { error: 'Enter your average sleep in hours.' }
  if ([energy, stress, adherence].some((v) => Number.isNaN(v))) return { error: 'Energy, stress and adherence are each a number from 1 to 10.' }
  const notes = str(data, 'notes').slice(0, 4000) || null
  if (weight === null && sleep === null && energy === null && stress === null && adherence === null && !notes) return { error: 'Fill in at least one field.' }

  // Photos were uploaded by the browser into this client's own folder.
  const uploaded = data.getAll('photo').map(String).filter((p) => p.startsWith(`${client.id}/`) && !p.includes('..'))
  const week = weekStart()
  const { data: existing } = await supabase.from('checkins').select('id, photo_paths, reviewed_at').eq('client_id', client.id).eq('week_start', week).maybeSingle()
  if (existing?.reviewed_at) return { error: 'This week’s check-in has already been reviewed. Your next one opens on Monday.' }
  const photos = Array.from(new Set([...(existing?.photo_paths ?? []), ...uploaded])).slice(0, 3)
  const row = { weight, sleep_hours: sleep, energy, stress, adherence, notes, photo_paths: photos }

  const { error } = existing ? await supabase.from('checkins').update(row).eq('id', existing.id) : await supabase.from('checkins').insert({ client_id: client.id, week_start: week, ...row })
  if (error) return fail(error)

  if (!existing) {
    // Tell this client's coach, and only them. No values go in the email.
    later(async () => {
      const admin = createAdminClient()
      const { data: record } = await admin.from('clients').select('coach_id').eq('id', client.id).maybeSingle()
      const { data: coach } = record?.coach_id ? await admin.from('profiles').select('email').eq('id', record.coach_id).maybeSingle() : { data: null }
      if (coach?.email) await sendPortalEmail(coach.email, ...emails.checkinSubmitted(client.full_name, client.id))
    })
  }
  refresh()
  revalidatePath('/portal/admin', 'layout')
  return { ok: existing ? 'Check-in updated.' : 'Check-in sent to your coach.' }
}
