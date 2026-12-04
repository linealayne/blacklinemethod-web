import { getDb, requireStaff } from '@/lib/portal/auth'
import { fileHref, logView } from '@/lib/portal/audit'
import { day, moment } from '@/lib/portal/format'
import { reviewCheckin } from '@/lib/portal/actions/records'
import { ActionForm, Submit } from '@/components/portal/forms'
import { CheckinValues } from '@/components/portal/CheckinValues'
import { CheckField, Empty, Panel, Status, TextAreaField, TextLink } from '@/components/portal/ui'

export default async function ClientCheckins({ params }: { params: { id: string } }) {
  const supabase = getDb()
  // The view is recorded once the viewer is known to be an admin, beside the read.
  const viewed = requireStaff().then(() => logView(supabase, 'checkin', params.id))
  const reading = supabase.from('checkins').select('*').eq('client_id', params.id).order('week_start', { ascending: false }).limit(52)
  const [{ data: checkins }] = await Promise.all([reading, viewed])

  if (!checkins?.length) {
    return (
      <Panel title="Check-ins" flush>
        <Empty>No check-ins yet. They appear here each week once the client starts submitting them.</Empty>
      </Panel>
    )
  }

  return (
    <>
      {checkins.map((c) => (
        <Panel
          key={c.id}
          id={`c-${c.id}`}
          title={`Week of ${day(c.week_start)}`}
          action={c.reviewed_at ? <Status tone="live">Reviewed</Status> : <Status tone="warn">Waiting for review</Status>}
        >
          <CheckinValues checkin={c} />
          {c.notes && (
            <div className="mt-5">
              <p className="bl-label mb-1">Their notes</p>
              <p className="blp-text whitespace-pre-wrap break-words">{c.notes}</p>
            </div>
          )}
          {c.photo_paths.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-x-6">
              {c.photo_paths.map((path, i) => (
                <TextLink key={path} href={fileHref('checkin-photos', path)} external>
                  Photo {i + 1}
                </TextLink>
              ))}
            </div>
          )}
          <p className="blp-dim mt-3">
            Submitted {moment(c.submitted_at, true)}
            {c.reviewed_at ? ` · reviewed ${moment(c.reviewed_at, true)}` : ''}
          </p>
          <div className="mt-5 border-t border-hairline pt-5">
            <ActionForm action={reviewCheckin}>
              <input type="hidden" name="checkin_id" value={c.id} />
              <TextAreaField label="Your reply" name="coach_reply" id={`r-${c.id}`} defaultValue={c.coach_reply ?? ''} help="The client is emailed that a reply is waiting. The email does not include what you write." />
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                <Submit size="sm" pending="Saving">
                  Save reply
                </Submit>
                {!c.reviewed_at && <CheckField label="Mark as reviewed" name="reviewed" id={`m-${c.id}`} defaultChecked />}
              </div>
            </ActionForm>
          </div>
        </Panel>
      ))}
    </>
  )
}
