import { FLAG_LABEL, num, rangeText } from '@/lib/portal/format'
import { MarkerChart, type MarkerPoint } from './MarkerChart'
import { Status } from './ui'

export interface TrendMarker {
  marker: string
  value: number
  unit: string | null
  reference_low: number | null
  reference_high: number | null
  flag: string | null
  coach_note: string | null
  report_date: string
}

interface Series {
  name: string
  unit: string | null
  low: number | null
  high: number | null
  points: MarkerPoint[]
  latest: TrendMarker
  notes: { date: string; note: string }[]
}

/** Groups results by marker name, oldest first, and puts out-of-range markers first. */
export function buildSeries(markers: TrendMarker[]): Series[] {
  const groups = new Map<string, TrendMarker[]>()
  markers.forEach((m) => {
    const key = m.marker.trim().toLowerCase()
    groups.set(key, [...(groups.get(key) ?? []), m])
  })
  const series = Array.from(groups.values()).map((rows) => {
    const sorted = rows.slice().sort((a, b) => a.report_date.localeCompare(b.report_date))
    const latest = sorted[sorted.length - 1]
    return {
      name: latest.marker,
      unit: latest.unit,
      low: latest.reference_low,
      high: latest.reference_high,
      points: sorted.map((r) => ({ date: r.report_date, value: Number(r.value), flag: r.flag })),
      latest,
      notes: sorted.filter((r) => r.coach_note).map((r) => ({ date: r.report_date, note: r.coach_note! })).reverse(),
    }
  })
  const out = (s: Series) => (s.latest.flag === 'above' || s.latest.flag === 'below' ? 0 : 1)
  return series.sort((a, b) => out(a) - out(b) || a.name.localeCompare(b.name))
}

/**
 * Every marker as its own small chart (small multiples, one scale each),
 * with the latest value, its standing against the range in words, and the
 * coach's notes. Shared by the admin's lab tab and the client's lab page.
 */
export function MarkerTrends({ markers, noteLabel = 'Coach note' }: { markers: TrendMarker[]; noteLabel?: string }) {
  const series = buildSeries(markers)
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {series.map((s) => {
        const out = s.latest.flag === 'above' || s.latest.flag === 'below'
        return (
          <article key={s.name} className="blp-panel min-w-0 p-5">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h3 className="bl-title break-words text-[1rem]">{s.name}</h3>
                <p className="blp-dim mt-1">{rangeText(s.low, s.high, s.unit)}</p>
              </div>
              <div className="flex-none text-right">
                <p className="blp-figure text-[1.5rem]">
                  {num(s.latest.value)}
                  {s.unit ? <span className="blp-dim ml-1.5 align-middle">{s.unit}</span> : null}
                </p>
                <div className="mt-1 flex justify-end">{s.latest.flag ? <Status tone={out ? 'warn' : 'live'}>{FLAG_LABEL[s.latest.flag]}</Status> : <Status>No range</Status>}</div>
              </div>
            </div>
            <div className="mt-5">
              <MarkerChart name={s.name} unit={s.unit} points={s.points} low={s.low} high={s.high} />
            </div>
            {s.notes.length > 0 && (
              <div className="mt-3 space-y-3 border-t border-hairline pt-4">
                {s.notes.slice(0, 3).map((n) => (
                  <div key={n.date}>
                    <p className="bl-label mb-1">{noteLabel}</p>
                    <p className="blp-text whitespace-pre-wrap">{n.note}</p>
                  </div>
                ))}
              </div>
            )}
          </article>
        )
      })}
    </div>
  )
}
