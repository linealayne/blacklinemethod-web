import { PortalLink as Link } from '@/components/portal/PortalLink'
import { getDb, requireStaff } from '@/lib/portal/auth'
import { logView } from '@/lib/portal/audit'
import { day, today } from '@/lib/portal/format'
import { createLabReport } from '@/lib/portal/actions/records'
import { ActionForm, Submit } from '@/components/portal/forms'
import { MarkerTrends } from '@/components/portal/MarkerTrends'
import { Uploader } from '@/components/portal/Uploader'
import { Empty, Panel, Status, TextField } from '@/components/portal/ui'

export default async function ClientLabs({ params }: { params: { id: string } }) {
  const supabase = getDb()
  // The view is recorded once the viewer is known to be an admin, beside the read.
  const viewed = requireStaff().then(() => logView(supabase, 'lab_report', params.id))
  const reading = supabase
    .from('lab_reports')
    .select('id, report_date, lab_name, file_path, lab_markers(marker, value, unit, reference_low, reference_high, flag, coach_note)')
    .eq('client_id', params.id)
    .order('report_date', { ascending: false })
  const [{ data: reports }] = await Promise.all([reading, viewed])

  const markers = (reports ?? []).flatMap((r) => r.lab_markers.map((m) => ({ ...m, value: Number(m.value), report_date: r.report_date })))

  return (
    <>
      <Panel title="New lab report">
        <ActionForm action={createLabReport}>
          <input type="hidden" name="client_id" value={params.id} />
          <div className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
            <TextField label="Report date" name="report_date" type="date" defaultValue={today()} max={today()} required />
            <TextField label="Lab" name="lab_name" autoComplete="off" placeholder="Name of the lab" />
            <Uploader bucket="lab-files" folder={params.id} accept="application/pdf,image/jpeg,image/png,image/webp,image/heic" maxMb={20} label="Report file (optional)" help="PDF or photo, up to 20 MB. Stored privately." />
          </div>
          <Submit pending="Creating">Create and enter markers</Submit>
        </ActionForm>
      </Panel>

      <Panel title="Reports" flush>
        {!reports?.length ? (
          <Empty>No lab reports yet. Create one above, then enter its markers.</Empty>
        ) : (
          <div className="blp-rows">
            {reports.map((r) => {
              const out = r.lab_markers.filter((m) => m.flag === 'above' || m.flag === 'below').length
              return (
                <Link key={r.id} href={`/portal/admin/clients/${params.id}/labs/${r.id}`} className="blp-row grid-cols-[minmax(0,1fr)_auto]">
                  <span className="blp-strong">{day(r.report_date)}</span>
                  {out > 0 ? <Status tone="warn">{out} outside range</Status> : r.lab_markers.length > 0 ? <Status tone="live">All in range</Status> : <Status>No markers</Status>}
                  <span className="blp-dim col-span-2">
                    {r.lab_name ?? 'Lab not named'} · {r.lab_markers.length} marker{r.lab_markers.length === 1 ? '' : 's'}
                    {r.file_path ? ' · file attached' : ''}
                  </span>
                </Link>
              )
            })}
          </div>
        )}
      </Panel>

      {markers.length > 0 && (
        <section>
          <h2 className="bl-label bl-label-strong mb-4">Trends</h2>
          <MarkerTrends markers={markers} noteLabel="Your note" />
        </section>
      )}
    </>
  )
}
