import { num } from '@/lib/portal/format'

export interface CheckinRow {
  weight: number | null
  sleep_hours: number | null
  energy: number | null
  stress: number | null
  adherence: number | null
}

/** The five weekly readings in one even row (two columns on phones). */
export function CheckinValues({ checkin }: { checkin: CheckinRow }) {
  const items = [
    { label: 'Weight', value: checkin.weight !== null ? `${num(checkin.weight)} lb` : null },
    { label: 'Sleep', value: checkin.sleep_hours !== null ? `${num(checkin.sleep_hours)} h` : null },
    { label: 'Energy', value: checkin.energy !== null ? `${checkin.energy} / 10` : null },
    { label: 'Stress', value: checkin.stress !== null ? `${checkin.stress} / 10` : null },
    { label: 'Adherence', value: checkin.adherence !== null ? `${checkin.adherence} / 10` : null },
  ]
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-5">
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="bl-label">{item.label}</dt>
          <dd className="blp-strong mt-1 tabular-nums">{item.value ?? <span className="text-body-dim">Not given</span>}</dd>
        </div>
      ))}
    </dl>
  )
}
