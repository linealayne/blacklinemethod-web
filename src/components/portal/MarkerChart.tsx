'use client'

import { useEffect, useMemo, useRef, useState } from 'react'

export interface MarkerPoint {
  /** YYYY-MM-DD */
  date: string
  value: number
  flag: string | null
}

const FLAG: Record<string, string> = { above: 'Above range', below: 'Below range', in_range: 'In range' }
const H = 190
const PAD = { top: 18, right: 46, bottom: 30, left: 14 }

const fmtDate = (ymd: string, year = false) => {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)))
}
const fmtNum = (n: number) => String(Number(n.toFixed(2)))
const toTime = (ymd: string) => {
  const [y, m, d] = ymd.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

/**
 * One marker over time, with its reference range as a quiet band.
 *
 * One series, so no legend: the heading above names it. The line and points
 * are bone; a point outside the range is tan, and says so in words in the
 * readout and in the values table, never by colour alone. The crosshair
 * snaps to the nearest result, so nobody has to aim at a 2px line.
 */
export function MarkerChart({ name, unit, points, low, high }: { name: string; unit: string | null; points: MarkerPoint[]; low: number | null; high: number | null }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(520)
  const [hover, setHover] = useState<number | null>(null)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setWidth(Math.max(240, Math.round(el.clientWidth)))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const geo = useMemo(() => {
    const values = points.map((p) => p.value)
    const bounds = [...values, ...(low !== null ? [low] : []), ...(high !== null ? [high] : [])]
    let min = Math.min(...bounds)
    let max = Math.max(...bounds)
    if (min === max) {
      min -= Math.abs(min) * 0.1 || 1
      max += Math.abs(max) * 0.1 || 1
    }
    const pad = (max - min) * 0.14
    min -= pad
    max += pad
    const innerW = width - PAD.left - PAD.right
    const innerH = H - PAD.top - PAD.bottom
    const times = points.map((p) => toTime(p.date))
    const t0 = Math.min(...times)
    const t1 = Math.max(...times)
    const x = (t: number) => (t1 === t0 ? PAD.left + innerW / 2 : PAD.left + ((t - t0) / (t1 - t0)) * innerW)
    const y = (v: number) => PAD.top + (1 - (v - min) / (max - min)) * innerH
    return { x, y, innerW, innerH, xs: times.map(x), ys: values.map(y), bandTop: high !== null ? y(high) : PAD.top, bandBottom: low !== null ? y(low) : PAD.top + innerH }
  }, [points, low, high, width])

  const hasBand = low !== null || high !== null
  const path = geo.xs.map((px, i) => `${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${geo.ys[i].toFixed(1)}`).join(' ')
  const last = points.length - 1
  const shown = hover ?? last
  const point = points[shown]

  const onMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const px = event.clientX - rect.left
    let nearest = 0
    geo.xs.forEach((value, i) => {
      if (Math.abs(value - px) < Math.abs(geo.xs[nearest] - px)) nearest = i
    })
    setHover(nearest)
  }

  const tipLeft = Math.min(Math.max(geo.xs[shown], 70), width - 70)

  return (
    <figure className="min-w-0">
      <div ref={box} className="relative w-full">
        <svg
          width={width}
          height={H}
          viewBox={`0 0 ${width} ${H}`}
          role="img"
          aria-label={`${name}: ${points.length} result${points.length === 1 ? '' : 's'}. Latest ${fmtNum(points[last].value)}${unit ? ` ${unit}` : ''} on ${fmtDate(points[last].date, true)}${points[last].flag ? `, ${FLAG[points[last].flag!]?.toLowerCase()}` : ''}.`}
          className="block touch-pan-y select-none"
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={() => setHover(null)}
        >
          {hasBand && (
            <g>
              <rect x={PAD.left} y={geo.bandTop} width={geo.innerW} height={Math.max(0, geo.bandBottom - geo.bandTop)} fill="rgb(var(--bl-offwhite-rgb) / 0.055)" />
              {high !== null && <line x1={PAD.left} x2={PAD.left + geo.innerW} y1={geo.bandTop} y2={geo.bandTop} stroke="rgb(var(--bl-rule-strong-rgb) / 0.7)" strokeWidth={1} />}
              {low !== null && <line x1={PAD.left} x2={PAD.left + geo.innerW} y1={geo.bandBottom} y2={geo.bandBottom} stroke="rgb(var(--bl-rule-strong-rgb) / 0.7)" strokeWidth={1} />}
              {high !== null && (
                <text x={width - PAD.right + 8} y={geo.bandTop + 4} className="fill-label font-sans text-[11px] tabular-nums">
                  {fmtNum(high)}
                </text>
              )}
              {low !== null && (
                <text x={width - PAD.right + 8} y={geo.bandBottom + 4} className="fill-label font-sans text-[11px] tabular-nums">
                  {fmtNum(low)}
                </text>
              )}
            </g>
          )}

          {/* baseline */}
          <line x1={PAD.left} x2={PAD.left + geo.innerW} y1={H - PAD.bottom} y2={H - PAD.bottom} stroke="rgb(var(--bl-hairline-rgb))" strokeWidth={1} />

          {/* crosshair */}
          {hover !== null && <line x1={geo.xs[hover]} x2={geo.xs[hover]} y1={PAD.top} y2={H - PAD.bottom} stroke="rgb(var(--bl-rule-strong-rgb))" strokeWidth={1} />}

          {points.length > 1 && <path d={path} fill="none" stroke="rgb(var(--bl-offwhite-rgb) / 0.85)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}

          {points.map((p, i) => {
            const out = p.flag === 'above' || p.flag === 'below'
            return (
              <circle
                key={`${p.date}-${i}`}
                cx={geo.xs[i]}
                cy={geo.ys[i]}
                r={i === shown && hover !== null ? 5.5 : 4.5}
                fill={out ? 'rgb(var(--bl-tan-rgb))' : 'rgb(var(--bl-offwhite-rgb))'}
                stroke="rgb(var(--bl-black-rgb))"
                strokeWidth={2}
              />
            )
          })}

          {/* dates: first and last only, so labels never collide */}
          <text x={PAD.left} y={H - 9} className="fill-label font-sans text-[11px]">
            {fmtDate(points[0].date, true)}
          </text>
          {points.length > 1 && (
            <text x={PAD.left + geo.innerW} y={H - 9} textAnchor="end" className="fill-label font-sans text-[11px]">
              {fmtDate(points[last].date, true)}
            </text>
          )}
        </svg>

        {/* readout: the latest result at rest, the nearest one under the pointer */}
        <div
          className="pointer-events-none absolute top-0 whitespace-nowrap border border-hairline bg-ink px-2.5 py-1.5"
          style={{ left: tipLeft, transform: `translate(-50%, ${Math.max(0, geo.ys[shown] - 62)}px)` }}
          aria-hidden="true"
        >
          <p className="font-sans text-[13px] leading-tight text-offwhite tabular-nums">
            {fmtNum(point.value)}
            {unit ? <span className="text-label"> {unit}</span> : null}
          </p>
          <p className="font-sans text-[11px] leading-tight text-label">
            {fmtDate(point.date, true)}
            {point.flag && point.flag !== 'in_range' ? <span className="text-tan"> · {FLAG[point.flag]}</span> : null}
          </p>
        </div>
      </div>

      <figcaption className="mt-2 flex min-h-[20px] flex-wrap items-center gap-x-5 gap-y-1">
        {hasBand && (
          <span className="blp-dim inline-flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-3 w-5 border-y border-rule-strong/70 bg-offwhite/[0.055]" />
            Reference range
          </span>
        )}
        {hasBand && (
          <span className="blp-dim inline-flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full bg-tan" />
            Outside the range
          </span>
        )}
      </figcaption>

      <details className="mt-2">
        <summary className="bl-label inline-flex min-h-[44px] items-center">All values</summary>
        <table className="blp-dim mb-2 w-full text-left">
          <thead>
            <tr>
              <th scope="col" className="py-1 pr-4 font-normal text-label">Date</th>
              <th scope="col" className="py-1 pr-4 font-normal text-label">Value</th>
              <th scope="col" className="py-1 font-normal text-label">Against the range</th>
            </tr>
          </thead>
          <tbody>
            {points
              .slice()
              .reverse()
              .map((p, i) => (
                <tr key={`${p.date}-${i}`} className="border-t border-hairline">
                  <td className="py-1.5 pr-4">{fmtDate(p.date, true)}</td>
                  <td className="py-1.5 pr-4 tabular-nums text-offwhite">
                    {fmtNum(p.value)} {unit}
                  </td>
                  <td className={`py-1.5 ${p.flag === 'above' || p.flag === 'below' ? 'text-tan' : ''}`}>{p.flag ? FLAG[p.flag] : 'No range'}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
