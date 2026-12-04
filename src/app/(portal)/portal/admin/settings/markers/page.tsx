import { requireStaff } from '@/lib/portal/auth'
import { num, rangeText } from '@/lib/portal/format'
import { deleteCatalogMarker, saveCatalogMarker } from '@/lib/portal/actions/settings'
import { ActionForm, ConfirmSubmit, Submit } from '@/components/portal/forms'
import { CheckField, Empty, Panel, Status, TextField } from '@/components/portal/ui'

type Marker = { id: string; name: string; unit: string | null; reference_low: number | null; reference_high: number | null; category: string | null; position: number; active: boolean }

function MarkerFields({ marker }: { marker?: Marker }) {
  const k = marker?.id ?? 'new'
  return (
    <>
      {marker && <input type="hidden" name="marker_id" value={marker.id} />}
      <div className="grid grid-cols-2 gap-x-6 lg:grid-cols-6">
        <TextField label="Marker" name="name" id={`n-${k}`} defaultValue={marker?.name ?? ''} autoComplete="off" required className="col-span-2" />
        <TextField label="Unit" name="unit" id={`u-${k}`} defaultValue={marker?.unit ?? ''} autoComplete="off" />
        <TextField label="Range low" name="reference_low" id={`l-${k}`} inputMode="decimal" defaultValue={num(marker?.reference_low)} />
        <TextField label="Range high" name="reference_high" id={`h-${k}`} inputMode="decimal" defaultValue={num(marker?.reference_high)} />
        <TextField label="Order" name="position" id={`p-${k}`} inputMode="numeric" defaultValue={marker?.position ?? ''} />
        <TextField label="Group" name="category" id={`c-${k}`} defaultValue={marker?.category ?? ''} autoComplete="off" placeholder="Lipids" className="col-span-2" />
      </div>
      {marker && <CheckField label="Active (offered when entering a report)" name="active" id={`a-${k}`} defaultChecked={marker.active} />}
    </>
  )
}

export default async function MarkerCatalog() {
  const { supabase } = await requireStaff()
  const { data } = await supabase.from('marker_catalog').select('*').order('category').order('position').order('name')
  const markers = data ?? []
  const groups = Array.from(new Set(markers.map((m) => m.category ?? 'Other')))

  return (
    <>
      <p className="blp-text max-w-[44rem]">
        The catalog fills a marker’s unit and reference range when you enter a report. These ranges are starting points: labs print their own, and some depend on age and sex. Check each one against your lab’s report, and correct the range on the report itself whenever it differs.
      </p>

      <Panel title="Add a marker">
        <ActionForm action={saveCatalogMarker} resetOnOk>
          <MarkerFields />
          <Submit pending="Adding">Add marker</Submit>
        </ActionForm>
      </Panel>

      {markers.length === 0 ? (
        <Panel flush>
          <Empty>The catalog is empty.</Empty>
        </Panel>
      ) : (
        groups.map((group) => (
          <Panel key={group} title={group} flush>
            <div className="blp-rows">
              {markers
                .filter((m) => (m.category ?? 'Other') === group)
                .map((m) => (
                  <details key={m.id} className="group">
                    <summary className="blp-row cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto]">
                      <span className="blp-strong break-words">{m.name}</span>
                      <Status tone={m.active ? 'live' : 'rest'}>{m.active ? 'Active' : 'Hidden'}</Status>
                      <span className="blp-dim col-span-2">{rangeText(m.reference_low, m.reference_high, m.unit)}</span>
                    </summary>
                    <div className="border-t border-hairline px-5 py-5 md:px-6">
                      <ActionForm action={saveCatalogMarker}>
                        <MarkerFields marker={m} />
                        <Submit size="sm" pending="Saving">
                          Save
                        </Submit>
                      </ActionForm>
                      <form action={deleteCatalogMarker} className="mt-2">
                        <input type="hidden" name="marker_id" value={m.id} />
                        <ConfirmSubmit confirm="Press again to remove">Remove from the catalog</ConfirmSubmit>
                      </form>
                      <p className="blp-dim mt-2">Removing a marker here never changes results already entered on a report.</p>
                    </div>
                  </details>
                ))}
            </div>
          </Panel>
        ))
      )}
    </>
  )
}
