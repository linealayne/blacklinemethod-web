import type { Metadata } from 'next'
import { requireClient } from '@/lib/portal/auth'
import { fileHref, logView } from '@/lib/portal/audit'
import { checkinDue } from '@/lib/portal/checkin-due'
import { day, moment, num, weekStart } from '@/lib/portal/format'
import { submitCheckin } from '@/lib/portal/actions/client'
import { ActionForm, Submit } from '@/components/portal/forms'
import { CheckinValues } from '@/components/portal/CheckinValues'
import { Uploader } from '@/components/portal/Uploader'
import { Empty, Page, Panel, Status, TextAreaField, TextField, TextLink } from '@/components/portal/ui'

export const metadata: Metadata = { title: 'Check-in' }

const PHOTO_TYPES = 'image/jpeg,image/png,image/webp,image/heic'

export default async function ClientCheckin() {
  const { client, supabase } = await requireClient()
  const reading = supabase.from('checkins').select('*').eq('client_id', client.id).order('week_start', { ascending: false }).limit(26)
  const [{ data: checkins }] = await Promise.all([reading, logView(supabase, 'checkin', client.id)])

  const week = weekStart()
  const current = (checkins ?? []).find((c) => c.week_start === week)
  const locked = Boolean(current?.reviewed_at)
  const due = checkinDue(client.checkin_day ?? 0, Boolean(current))
  const history = (checkins ?? []).filter((c) => c.week_start !== week)
  const slots = Math.max(0, 3 - (current?.photo_paths.length ?? 0))

  return (
    <Page label="Check-in" title="Weekly check-in." lead={due.text} narrow>
      <Panel title={`Week of ${day(week)}`} action={current ? <Status tone={locked ? 'live' : 'warn'}>{locked ? 'Reviewed' : 'Sent'}</Status> : undefined}>
        {locked && current ? (
          <CheckinValues checkin={current} />
        ) : (
          <ActionForm action={submitCheckin}>
            <div className="grid grid-cols-2 gap-x-6 sm:grid-cols-5">
              <TextField label="Weight (lb)" name="weight" inputMode="decimal" autoComplete="off" defaultValue={num(current?.weight)} />
              <TextField label="Sleep (hours)" name="sleep_hours" inputMode="decimal" autoComplete="off" defaultValue={num(current?.sleep_hours)} />
              <TextField label="Energy, 1 to 10" name="energy" inputMode="numeric" autoComplete="off" defaultValue={current?.energy ?? ''} />
              <TextField label="Stress, 1 to 10" name="stress" inputMode="numeric" autoComplete="off" defaultValue={current?.stress ?? ''} />
              <TextField label="Adherence, 1 to 10" name="adherence" inputMode="numeric" autoComplete="off" defaultValue={current?.adherence ?? ''} className="col-span-2 sm:col-span-1" />
            </div>
            <TextAreaField label="Notes for your coach" name="notes" defaultValue={current?.notes ?? ''} help="How the week went, what was hard, anything you want looked at." />
            {slots > 0 && (
              <fieldset className="mb-2">
                <legend className="mb-3 block font-sans text-[10px] uppercase tracking-[0.2em] text-label">Progress photos (optional, up to 3)</legend>
                <div className="grid gap-x-6 sm:grid-cols-3">
                  {Array.from({ length: slots }, (_, i) => (
                    <Uploader key={i} bucket="checkin-photos" folder={client.id} accept={PHOTO_TYPES} maxMb={10} label={`Photo ${(current?.photo_paths.length ?? 0) + i + 1}`} help="Up to 10 MB. Private." pathName="photo" fileName={`photo_name_${i}`} />
                  ))}
                </div>
              </fieldset>
            )}
            <Submit pending="Sending">{current ? 'Update check-in' : 'Send check-in'}</Submit>
          </ActionForm>
        )}
        {current && current.photo_paths.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-x-6">
            {current.photo_paths.map((path, i) => (
              <TextLink key={path} href={fileHref('checkin-photos', path)} external>
                Photo {i + 1}
              </TextLink>
            ))}
          </div>
        )}
        {current?.coach_reply && (
          <div className="mt-5 border-t border-hairline pt-5">
            <p className="bl-label mb-2 text-tan">Your coach replied · {moment(current.replied_at)}</p>
            <p className="blp-text whitespace-pre-wrap break-words">{current.coach_reply}</p>
          </div>
        )}
        {!locked && current && <p className="blp-dim mt-2">You can update this until your coach reviews it.</p>}
      </Panel>

      <section>
        <h2 className="bl-label bl-label-strong mb-4">Earlier weeks</h2>
        {history.length === 0 ? (
          <Panel flush>
            <Empty>Your past check-ins and your coach’s replies appear here.</Empty>
          </Panel>
        ) : (
          <div className="space-y-5">
            {history.map((c) => (
              <Panel key={c.id} title={`Week of ${day(c.week_start)}`} action={<Status tone={c.reviewed_at ? 'live' : 'rest'}>{c.reviewed_at ? 'Reviewed' : 'Sent'}</Status>}>
                <CheckinValues checkin={c} />
                {c.notes && (
                  <div className="mt-5">
                    <p className="bl-label mb-1">Your notes</p>
                    <p className="blp-text whitespace-pre-wrap break-words">{c.notes}</p>
                  </div>
                )}
                {c.photo_paths.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-x-6">
                    {c.photo_paths.map((path, i) => (
                      <TextLink key={path} href={fileHref('checkin-photos', path)} external>
                        Photo {i + 1}
                      </TextLink>
                    ))}
                  </div>
                )}
                {c.coach_reply && (
                  <div className="mt-5 border-t border-hairline pt-5">
                    <p className="bl-label mb-2 text-tan">Your coach replied · {moment(c.replied_at)}</p>
                    <p className="blp-text whitespace-pre-wrap break-words">{c.coach_reply}</p>
                  </div>
                )}
              </Panel>
            ))}
          </div>
        )}
      </section>
    </Page>
  )
}
