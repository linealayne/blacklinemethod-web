import { money, moment } from '@/lib/portal/format'
import { Empty, Status } from './ui'

export interface PaymentRow {
  id: string
  description: string | null
  amount_cents: number
  currency: string
  status: string
  failure_reason: string | null
  paid_at: string | null
  created_at: string
  hosted_invoice_url: string | null
  receipt_url: string | null
}

const TONE: Record<string, 'live' | 'warn' | 'rest'> = { paid: 'live', failed: 'warn', pending: 'rest', refunded: 'rest', void: 'rest' }
const LABEL: Record<string, string> = { paid: 'Paid', failed: 'Failed', pending: 'Pending', refunded: 'Refunded', void: 'Void' }

/** A list of charges. Shared by the admin's billing tab and the client's. */
export function PaymentRows({ payments, empty = 'No payments yet.' }: { payments: PaymentRow[]; empty?: string }) {
  if (payments.length === 0) return <Empty>{empty}</Empty>
  return (
    <div className="blp-rows">
      {payments.map((p) => {
        const link = p.receipt_url ?? p.hosted_invoice_url
        return (
          <div key={p.id} className="blp-row grid-cols-[minmax(0,1fr)_auto]">
            <span className="blp-strong tabular-nums">{money(p.amount_cents, p.currency)}</span>
            <Status tone={TONE[p.status] ?? 'rest'}>{LABEL[p.status] ?? p.status}</Status>
            <span className="blp-dim col-span-2 break-words">
              {p.description ?? 'Payment'} · {moment(p.paid_at ?? p.created_at)}
              {p.status === 'failed' && p.failure_reason ? ` · ${p.failure_reason}` : ''}
            </span>
            {link && (
              <a href={link} target="_blank" rel="noopener noreferrer" className="bl-label col-span-2 inline-flex min-h-[44px] items-center hover:text-offwhite">
                {p.receipt_url ? 'Receipt' : 'Invoice'}
              </a>
            )}
          </div>
        )
      })}
    </div>
  )
}
