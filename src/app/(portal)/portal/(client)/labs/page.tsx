import type { Metadata } from 'next'
import { requireClient } from '@/lib/portal/auth'
import { fileHref, logView } from '@/lib/portal/audit'
import { day } from '@/lib/portal/format'
import { MarkerTrends } from '@/components/portal/MarkerTrends'
import { Empty, Page, Panel, TextLink } from '@/components/portal/ui'

export const metadata: Metadata = { title: 'Labs' }

const LAB_DISCLAIMER = 'This is coaching guidance, not medical advice. Review lab results with your physician.'

export default async function ClientLabs() {
  const { client, supabase } = await requireClient()
  const reading = supabase
    .from('lab_reports')
    .select('id, report_date, lab_name, file_path, coach_note, lab_markers(marker, value, unit, reference_low, reference_high, flag, coach_note)')
    .eq('client_id', client.id)
    .order('report_date', { ascending: false })
  const [{ data: reports }] = await Promise.all([reading, logView(supabase, 'lab_report', client.id)])

  const markers = (reports ?? []).flatMap((r) => r.lab_markers.map((m) => ({ ...m, value: Number(m.value), report_date: r.report_date })))

  return (
    <Page label="Labs" title="Your labs." lead={LAB_DISCLAIMER}>
      {markers.length === 0 ? (
        <Panel flush>
          <Empty>No lab results yet. They appear here when your coach adds them.</Empty>
        </Panel>
      ) : (
        <MarkerTrends markers={markers} />
      )}

      {(reports?.length ?? 0) > 0 && (
        <Panel title="Reports" flush>
          <div className="blp-rows">
            {reports!.map((r) => (
              <div key={r.id} className="blp-row grid-cols-1">
                <p className="blp-strong">{day(r.report_date)}</p>
                <p className="blp-dim">
                  {r.lab_name ?? 'Lab report'} · {r.lab_markers.length} marker{r.lab_markers.length === 1 ? '' : 's'}
                </p>
                {r.coach_note && (
                  <div className="mt-2">
                    <p className="bl-label mb-1">Coach note</p>
                    <p className="blp-text whitespace-pre-wrap break-words">{r.coach_note}</p>
                  </div>
                )}
                {r.file_path && (
                  <TextLink href={fileHref('lab-files', r.file_path)} external>
                    Open the report file
                  </TextLink>
                )}
              </div>
            ))}
          </div>
        </Panel>
      )}

      <p className="blp-dim max-w-[44rem]">{LAB_DISCLAIMER}</p>
    </Page>
  )
}
