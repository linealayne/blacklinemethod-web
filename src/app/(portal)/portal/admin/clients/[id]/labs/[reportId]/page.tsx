import { notFound } from 'next/navigation'
import { PortalLink as Link } from '@/components/portal/PortalLink'
import { getDb, requireStaff } from '@/lib/portal/auth'
import { fileHref, logView } from '@/lib/portal/audit'
import { UUID } from '@/lib/portal/form'
import { day, FLAG_LABEL, num, rangeText } from '@/lib/portal/format'
import { addLabMarker, deleteLabMarker, deleteLabReport, notifyLabsPosted, updateLabMarker, updateLabReport } from '@/lib/portal/actions/records'
import { ActionForm, ConfirmSubmit, Submit } from '@/components/portal/forms'
import { MarkerAddFields } from '@/components/portal/MarkerAdd'
import { Uploader } from '@/components/portal/Uploader'
import { Empty, Panel, Status, TextAreaField, TextField, TextLink } from '@/components/portal/ui'

export default async function LabReportPage({ params }: { params: { id: string; reportId: string } }) {
  const supabase = getDb()
  if (!UUID.test(params.reportId)) notFound()
  const [, { data: report }, { data: catalog }] = await Promise.all([
    requireStaff(),
    supabase.from('lab_reports').select('*, lab_markers(*)').eq('id', params.reportId).eq('client_id', params.id).maybeSingle(),
    supabase.from('marker_catalog').select('id, name, unit, reference_low, reference_high, category').eq('active', true).order('position'),
  ])
  if (!report) notFound()
  await logView(supabase, 'lab_report', params.id, report.id)

  const markers = report.lab_markers.slice().sort((a, b) => a.position - b.position)
  const used = new Set(markers.map((m) => m.catalog_id))
  const base = `/portal/admin/clients/${params.id}/labs`

  return (
    <>
      <Link href={base} className="bl-label inline-flex min-h-[44px] items-center gap-3 transition-colors duration-600 hover:text-offwhite">
        <span aria-hidden="true">&larr;</span>
        All lab reports
      </Link>

      <Panel title={`Report of ${day(report.report_date)}`} action={report.file_path ? <TextLink href={fileHref('lab-files', report.file_path)} external>Open the file</TextLink> : undefined}>
        <ActionForm action={updateLabReport}>
          <input type="hidden" name="report_id" value={report.id} />
          <div className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
            <TextField label="Report date" name="report_date" type="date" defaultValue={report.report_date} required />
            <TextField label="Lab" name="lab_name" defaultValue={report.lab_name ?? ''} autoComplete="off" />
            <Uploader bucket="lab-files" folder={params.id} accept="application/pdf,image/jpeg,image/png,image/webp,image/heic" maxMb={20} label={report.file_path ? 'Replace the file' : 'Report file'} help={report.file_name ? `Current: ${report.file_name}` : 'PDF or photo, up to 20 MB.'} />
          </div>
          <TextAreaField label="Note on this report" name="coach_note" defaultValue={report.coach_note ?? ''} help="The client sees this note with the report." />
          <Submit pending="Saving">Save report</Submit>
        </ActionForm>
      </Panel>

      <Panel title="Add a marker">
        <ActionForm action={addLabMarker} resetOnOk>
          <input type="hidden" name="report_id" value={report.id} />
          {/* keyed on the count: the picker starts fresh after each marker is added */}
          <MarkerAddFields key={markers.length} catalog={(catalog ?? []).filter((c) => !used.has(c.id))} />
          <TextAreaField label="Note on this marker" name="coach_note" className="[&_textarea]:min-h-[72px]" help="Optional. The client sees it beside the marker." />
          <Submit pending="Adding">Add marker</Submit>
        </ActionForm>
      </Panel>

      <Panel title={`${markers.length} marker${markers.length === 1 ? '' : 's'}`} flush>
        {markers.length === 0 ? (
          <Empty>No markers entered yet.</Empty>
        ) : (
          <div className="blp-rows">
            {markers.map((m) => {
              const out = m.flag === 'above' || m.flag === 'below'
              return (
                <details key={m.id} className="group">
                  <summary className="blp-row cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1.3fr)_8rem_minmax(0,1fr)_9rem]">
                    <span className="blp-strong break-words">{m.marker}</span>
                    <span className={`blp-text tabular-nums ${out ? 'text-tan' : 'text-offwhite'}`}>
                      {num(m.value)} <span className="blp-dim">{m.unit}</span>
                    </span>
                    <span className="blp-dim">{rangeText(m.reference_low, m.reference_high, m.unit)}</span>
                    <span className="justify-self-end sm:justify-self-start">{m.flag ? <Status tone={out ? 'warn' : 'live'}>{FLAG_LABEL[m.flag]}</Status> : <Status>No range</Status>}</span>
                    {m.coach_note && <span className="blp-dim col-span-2 whitespace-pre-wrap sm:col-span-4">Note: {m.coach_note}</span>}
                    <span className="bl-label col-span-2 sm:col-span-4 group-open:hidden">Edit</span>
                  </summary>
                  <div className="border-t border-hairline px-5 py-5 md:px-6">
                    <ActionForm action={updateLabMarker}>
                      <input type="hidden" name="marker_id" value={m.id} />
                      <div className="grid gap-x-6 grid-cols-2 lg:grid-cols-4">
                        <TextField label="Value" name="value" id={`v-${m.id}`} inputMode="decimal" defaultValue={num(m.value)} required />
                        <TextField label="Unit" name="unit" id={`u-${m.id}`} defaultValue={m.unit ?? ''} />
                        <TextField label="Range low" name="reference_low" id={`l-${m.id}`} inputMode="decimal" defaultValue={num(m.reference_low)} />
                        <TextField label="Range high" name="reference_high" id={`h-${m.id}`} inputMode="decimal" defaultValue={num(m.reference_high)} />
                      </div>
                      <TextAreaField label="Note on this marker" name="coach_note" id={`n-${m.id}`} defaultValue={m.coach_note ?? ''} className="[&_textarea]:min-h-[72px]" />
                      <Submit size="sm" pending="Saving">
                        Save marker
                      </Submit>
                    </ActionForm>
                    <form action={deleteLabMarker} className="mt-2">
                      <input type="hidden" name="marker_id" value={m.id} />
                      <ConfirmSubmit confirm="Press again to remove">Remove marker</ConfirmSubmit>
                    </form>
                  </div>
                </details>
              )
            })}
          </div>
        )}
      </Panel>

      <div className="grid items-start gap-8 lg:grid-cols-2">
        <Panel title="Tell the client">
          <ActionForm action={notifyLabsPosted}>
            <input type="hidden" name="client_id" value={params.id} />
            <p className="blp-dim mb-4">The client can already see this report in their portal. This sends a short email saying new results are posted. It contains no values.</p>
            <Submit variant="ghost" pending="Sending">
              Email the client
            </Submit>
          </ActionForm>
        </Panel>
        <Panel title="Remove">
          <form action={deleteLabReport} className="space-y-4">
            <input type="hidden" name="report_id" value={report.id} />
            <p className="blp-dim">Deletes this report, its markers and its file.</p>
            <ConfirmSubmit confirm="Press again to delete" pending="Deleting">Delete report</ConfirmSubmit>
          </form>
        </Panel>
      </div>
    </>
  )
}
