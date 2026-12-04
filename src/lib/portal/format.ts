/** Formatting shared by the portal. The practice runs on Central time. */
export const TZ = 'America/Chicago'

export function money(cents: number | null | undefined, currency = 'usd') {
  if (cents === null || cents === undefined) return 'Not set'
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100)
}

/** "2026-12-03" (a calendar date, no time zone) as "Dec 3, 2026". */
export function day(value: string | null | undefined, opts: Intl.DateTimeFormatOptions = {}) {
  if (!value) return ''
  const [y, m, d] = value.slice(0, 10).split('-').map(Number)
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC', ...opts }).format(
    new Date(Date.UTC(y, m - 1, d))
  )
}

/** A timestamp, shown in Central time. */
export function moment(value: string | null | undefined, withTime = false) {
  if (!value) return ''
  return new Intl.DateTimeFormat('en-US', {
    timeZone: TZ,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
  }).format(new Date(value))
}

/** Today's calendar date in Central time, as YYYY-MM-DD. */
export function today() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())
}

export function addDays(date: string, days: number) {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** The Monday of the week that contains `date` (YYYY-MM-DD). */
export function weekStart(date: string = today()) {
  const [y, m, d] = date.split('-').map(Number)
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay() // 0 = Sunday
  return addDays(date, -((dow + 6) % 7))
}

/** 0 = Sunday. */
export function weekday(date: string = today()) {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** The first instant of a calendar month in Central time, as an ISO string. */
export function monthStartISO(offset = 0) {
  const [y, m] = today().split('-').map(Number)
  const first = new Date(Date.UTC(y, m - 1 + offset, 1))
  const ymd = first.toISOString().slice(0, 10)
  return zonedMidnight(ymd)
}

/** Midnight Central on a calendar date, as an ISO string. */
export function zonedMidnight(ymd: string) {
  const guess = new Date(`${ymd}T06:00:00Z`) // CST is UTC-6, CDT is UTC-5
  const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' }).format(guess))
  return new Date(guess.getTime() - hour * 3600_000).toISOString()
}

export function num(value: number | string | null | undefined) {
  if (value === null || value === undefined || value === '') return ''
  const n = Number(value)
  if (!Number.isFinite(n)) return ''
  return String(Number(n.toFixed(2)))
}

export const PLAN_TYPE_LABEL: Record<string, string> = {
  monthly_subscription: 'Monthly subscription',
  session_pack: 'Session pack',
  per_session: 'Per session',
}

export const STATUS_LABEL: Record<string, string> = {
  lead: 'Lead',
  onboarding: 'Onboarding',
  active: 'Active',
  paused: 'Paused',
  ended: 'Ended',
}

export function planSummary(plan: { type: string; amount_cents: number | null; billing_interval: string | null; sessions_included: number | null; currency?: string } | null | undefined) {
  if (!plan) return 'No plan'
  const amount = plan.amount_cents === null ? 'amount not set' : money(plan.amount_cents, plan.currency)
  if (plan.type === 'monthly_subscription') return `${amount} per ${plan.billing_interval ?? 'month'}`
  if (plan.type === 'session_pack') return `${amount} for ${plan.sessions_included ?? '?'} sessions`
  return `${amount} per session`
}

/** A lab flag in words. A flag is never shown as colour alone. */
export const FLAG_LABEL: Record<string, string> = { above: 'Above range', below: 'Below range', in_range: 'In range' }

export function rangeText(low: number | null, high: number | null, unit?: string | null) {
  const u = unit ? ` ${unit}` : ''
  if (low !== null && high !== null) return `${num(low)} to ${num(high)}${u}`
  if (low !== null) return `${num(low)}${u} or above`
  if (high !== null) return `${num(high)}${u} or below`
  return 'No reference range'
}
