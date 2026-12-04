'use client'

import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export interface CatalogEntry {
  id: string
  name: string
  unit: string | null
  reference_low: number | null
  reference_high: number | null
  category: string | null
}

const text = (n: number | null) => (n === null ? '' : String(n))

/**
 * The fields for adding a marker to a report. Choosing a catalog marker
 * fills its unit and default range; the admin then types the value and
 * corrects the range to match the one printed on the report.
 */
export function MarkerAddFields({ catalog }: { catalog: CatalogEntry[] }) {
  const [picked, setPicked] = useState('')
  const [unit, setUnit] = useState('')
  const [low, setLow] = useState('')
  const [high, setHigh] = useState('')

  const groups = Array.from(new Set(catalog.map((c) => c.category ?? 'Other')))

  return (
    <div className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-6">
      <div className="min-w-0 lg:col-span-2">
        <Label htmlFor="m-catalog">Marker</Label>
        <select
          id="m-catalog"
          name="catalog_id"
          className="blp-select"
          value={picked}
          onChange={(event) => {
            const id = event.target.value
            setPicked(id)
            const entry = catalog.find((c) => c.id === id)
            setUnit(entry?.unit ?? '')
            setLow(text(entry?.reference_low ?? null))
            setHigh(text(entry?.reference_high ?? null))
          }}
        >
          <option value="">Not in the catalog</option>
          {groups.map((group) => (
            <optgroup key={group} label={group}>
              {catalog
                .filter((c) => (c.category ?? 'Other') === group)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        <p className="blp-help">{picked ? 'Range filled from the catalog. Match it to the report.' : ' '}</p>
      </div>
      {!picked && (
        <div className="min-w-0 lg:col-span-2">
          <Label htmlFor="m-name">Marker name</Label>
          <Input id="m-name" name="marker" autoComplete="off" />
          <p className="blp-help">For a marker that is not in the catalog.</p>
        </div>
      )}
      <div className="min-w-0">
        <Label htmlFor="m-value">Value</Label>
        <Input id="m-value" name="value" inputMode="decimal" autoComplete="off" required />
        <p className="blp-help">{' '}</p>
      </div>
      <div className="min-w-0">
        <Label htmlFor="m-unit">Unit</Label>
        <Input id="m-unit" name="unit" autoComplete="off" value={unit} onChange={(e) => setUnit(e.target.value)} />
        <p className="blp-help">{' '}</p>
      </div>
      <div className="min-w-0">
        <Label htmlFor="m-low">Range low</Label>
        <Input id="m-low" name="reference_low" inputMode="decimal" autoComplete="off" value={low} onChange={(e) => setLow(e.target.value)} />
        <p className="blp-help">{' '}</p>
      </div>
      <div className="min-w-0">
        <Label htmlFor="m-high">Range high</Label>
        <Input id="m-high" name="reference_high" inputMode="decimal" autoComplete="off" value={high} onChange={(e) => setHigh(e.target.value)} />
        <p className="blp-help">{' '}</p>
      </div>
    </div>
  )
}
