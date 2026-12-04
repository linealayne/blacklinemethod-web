import type { PostgrestError } from '@supabase/supabase-js'
import type { FormState } from '@/components/portal/forms'

/** Small readers for FormData. Everything a person types is a string. */
export const str = (data: FormData, key: string) => String(data.get(key) ?? '').trim()
export const strOrNull = (data: FormData, key: string) => str(data, key) || null
export const bool = (data: FormData, key: string) => data.get(key) === 'on' || data.get(key) === 'true'

export function numOrNull(data: FormData, key: string) {
  const raw = str(data, key).replace(/,/g, '')
  if (raw === '') return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : NaN
}

export function intOrNull(data: FormData, key: string) {
  const n = numOrNull(data, key)
  if (n === null || Number.isNaN(n)) return n
  return Math.round(n)
}

/** Dollars typed by an admin ("315" or "315.50") to integer cents. */
export function centsOrNull(data: FormData, key: string) {
  const raw = str(data, key).replace(/[$,\s]/g, '')
  if (raw === '') return null
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return NaN
  return Math.round(Number(raw) * 100)
}

export function dateOrNull(data: FormData, key: string) {
  const raw = str(data, key)
  if (raw === '') return null
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : 'invalid'
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Turns a database refusal into a sentence. Messages raised on purpose by
 * the database (P0001) are already written for people and pass through.
 */
export function fail(error: PostgrestError | { message: string; code?: string } | null, fallback = 'That could not be saved. Try again.'): FormState {
  if (!error) return { error: fallback }
  if (error.code === 'P0001') return { error: error.message }
  if (error.code === '23505') return { error: 'That already exists.' }
  if (error.code === '42501') return { error: 'You do not have access to do that.' }
  if (error.code === '23514' || error.code === '22P02' || error.code === '22003') return { error: 'One of those values is not valid.' }
  return { error: fallback }
}

/** A storage path made safe: letters, digits, dot, dash and underscore only. */
export function safeFileName(name: string) {
  const cleaned = name.normalize('NFKD').replace(/[^\w.\-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
  return (cleaned || 'file').slice(-80)
}
