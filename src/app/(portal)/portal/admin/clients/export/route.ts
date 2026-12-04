import { NextResponse, type NextRequest } from 'next/server'
import { getViewer } from '@/lib/portal/auth'
import { coachList, pickCoach } from '@/lib/portal/admin-data'
import { planSummary } from '@/lib/portal/format'

// A spreadsheet must never run a cell as a formula.
const cell = (value: unknown) => {
  let text = value === null || value === undefined ? '' : String(value)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

/**
 * The client list as CSV. Read with the viewer's own session, so the file
 * holds exactly the clients row level security lets them see. The coach
 * column is written for the owner only.
 */
export async function GET(request: NextRequest) {
  const viewer = await getViewer()
  if (!viewer?.profile || viewer.profile.role === 'client') return new NextResponse('Not found', { status: 404 })
  const { supabase, profile } = viewer
  const isOwner = profile.role === 'owner'
  const params = request.nextUrl.searchParams
  const coaches = await coachList(supabase)
  const coach = pickCoach(isOwner, coaches, params.get('coach') ?? undefined)
  const status = params.get('status') ?? ''
  const q = (params.get('q') ?? '').replace(/[%,()*\\"']/g, ' ').trim().slice(0, 80)

  let query = supabase
    .from('clients')
    .select('full_name, email, phone, status, start_date, coach_id, plans(type, amount_cents, billing_interval, sessions_included, currency, status)')
    .order('full_name')
  if (['lead', 'onboarding', 'active', 'paused', 'ended'].includes(status)) query = query.eq('status', status)
  if (coach) query = query.eq('coach_id', coach)
  if (q) query = query.or(`full_name.ilike.%${q}%,email.ilike.%${q}%`)
  const { data } = await query

  const header = ['Name', 'Email', 'Phone', 'Status', 'Start date', 'Plan', 'Billing status', ...(isOwner ? ['Coach'] : [])]
  const lines = (data ?? []).map((c) => {
    const plan = c.plans.find((p) => ['draft', 'pending', 'active', 'past_due'].includes(p.status))
    return [c.full_name, c.email, c.phone, c.status, c.start_date, plan ? planSummary(plan) : '', plan?.status ?? '', ...(isOwner ? [coaches.find((x) => x.id === c.coach_id)?.display_name ?? ''] : [])]
      .map(cell)
      .join(',')
  })
  const csv = [header.map(cell).join(','), ...lines].join('\r\n')

  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="blackline-clients-${new Date().toISOString().slice(0, 10)}.csv"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
