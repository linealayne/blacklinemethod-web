import { PortalLink as Link } from '@/components/portal/PortalLink'
import Image from 'next/image'
import { cn } from '@/lib/utils'
import { Label } from '@/components/ui/label'
import { Input, type InputProps } from '@/components/ui/input'
import { Textarea, type TextareaProps } from '@/components/ui/textarea'

/**
 * The portal's building blocks. All server components: no state, no effects.
 * Colours come from the palette tokens only (see CLAUDE.md, "Colour").
 */

/** The Cut B beside the wordmark: the portal's lockup. */
export function Brand({ href = '/portal' }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 py-2 text-offwhite transition-opacity duration-600 hover:opacity-70" aria-label="Blackline portal, home">
      <Image src="/brand/blackline-mark-small.svg" alt="" width={30} height={30} unoptimized priority className="h-[30px] w-[30px] flex-none" />
      <span className="bl-wordmark">BLACKLINE</span>
    </Link>
  )
}

export function Page({
  label,
  title,
  lead,
  actions,
  back,
  children,
  narrow = false,
}: {
  label?: string
  title: string
  lead?: React.ReactNode
  actions?: React.ReactNode
  back?: { href: string; label: string }
  children: React.ReactNode
  narrow?: boolean
}) {
  return (
    <div className={cn('bl-wrap pb-24 pt-8 md:pt-12', narrow && 'max-w-[880px]')}>
      {back && (
        <Link href={back.href} className="bl-label mb-5 inline-flex min-h-[44px] items-center gap-3 transition-colors duration-600 hover:text-offwhite">
          <span aria-hidden="true">&larr;</span>
          {back.label}
        </Link>
      )}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {label && <p className="bl-label mb-3 text-tan">{label}</p>}
          <h1 className="bl-h3 break-words">{title}</h1>
          {lead && <div className="blp-text mt-3 max-w-[40rem]">{lead}</div>}
        </div>
        {actions && <div className="flex flex-none flex-wrap items-center gap-3">{actions}</div>}
      </div>
      <span className="bl-rule mt-7" aria-hidden="true" />
      <div className="mt-8 space-y-8">{children}</div>
    </div>
  )
}

export function Panel({
  title,
  action,
  children,
  flush = false,
  className,
  id,
}: {
  title?: string
  action?: React.ReactNode
  children: React.ReactNode
  /** no inner padding: for row lists and tables */
  flush?: boolean
  className?: string
  id?: string
}) {
  return (
    <section id={id} className={cn('blp-panel', className)}>
      {(title || action) && (
        <div className="blp-panel-head">
          {title ? <h2 className="bl-label bl-label-strong">{title}</h2> : <span />}
          {action}
        </div>
      )}
      <div className={flush ? undefined : 'blp-panel-body'}>{children}</div>
    </section>
  )
}

export function Stat({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: 'warn' }) {
  return (
    <div className="blp-panel flex min-h-[132px] flex-col justify-between p-5">
      <p className="bl-label">{label}</p>
      <div>
        <p className={cn('blp-figure', tone === 'warn' && 'text-tan')}>{value}</p>
        <p className="blp-dim mt-1 min-h-[20px]">{sub ?? ' '}</p>
      </div>
    </div>
  )
}

export function Status({ tone = 'rest', children }: { tone?: 'live' | 'warn' | 'rest'; children: React.ReactNode }) {
  return (
    <span className="bl-label blp-status" data-tone={tone}>
      {children}
    </span>
  )
}

const CLIENT_TONE: Record<string, 'live' | 'warn' | 'rest'> = { active: 'live', onboarding: 'warn', lead: 'rest', paused: 'rest', ended: 'rest' }
export function ClientStatus({ status }: { status: string }) {
  return <Status tone={CLIENT_TONE[status] ?? 'rest'}>{status}</Status>
}

export function Empty({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-4 px-5 py-8 md:px-6">
      <p className="blp-dim max-w-[34rem]">{children}</p>
      {action}
    </div>
  )
}

/** A quiet text link in the label face. At least 44px tall. */
export function TextLink({ href, children, className, external }: { href: string; children: React.ReactNode; className?: string; external?: boolean }) {
  const cls = cn('bl-link group', className)
  const inner = (
    <>
      <span className="bl-underline">{children}</span>
      <span className="bl-arrow" aria-hidden="true" />
    </>
  )
  if (external) {
    return (
      <a href={href} className={cls} target="_blank" rel="noopener noreferrer">
        {inner}
      </a>
    )
  }
  return (
    <Link href={href} className={cls}>
      {inner}
    </Link>
  )
}

/* ------------------------------------------------------------------
   Fields. The helper line always occupies one line of space, with or
   without text, so a message never moves the fields around it.
   ------------------------------------------------------------------ */

export function Field({ label, htmlFor, help, children, className }: { label: string; htmlFor: string; help?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      <p className="blp-help" id={`${htmlFor}-help`}>
        {help ?? ' '}
      </p>
    </div>
  )
}

export function TextField({ label, help, className, id, ...props }: InputProps & { label: string; help?: React.ReactNode }) {
  const fieldId = id ?? `f-${props.name}`
  return (
    <Field label={label} htmlFor={fieldId} help={help} className={className}>
      <Input id={fieldId} aria-describedby={`${fieldId}-help`} {...props} />
    </Field>
  )
}

export function TextAreaField({ label, help, className, id, ...props }: TextareaProps & { label: string; help?: React.ReactNode }) {
  const fieldId = id ?? `f-${props.name}`
  return (
    <Field label={label} htmlFor={fieldId} help={help} className={className}>
      <Textarea id={fieldId} aria-describedby={`${fieldId}-help`} {...props} />
    </Field>
  )
}

export function SelectField({
  label,
  help,
  className,
  id,
  options,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label: string; help?: React.ReactNode; options: { value: string; label: string }[] }) {
  const fieldId = id ?? `f-${props.name}`
  return (
    <Field label={label} htmlFor={fieldId} help={help} className={className}>
      <select id={fieldId} aria-describedby={`${fieldId}-help`} className="blp-select" {...props}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  )
}

export function CheckField({ label, id, className, ...props }: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: React.ReactNode }) {
  const fieldId = id ?? `f-${props.name}`
  return (
    <label htmlFor={fieldId} className={cn('flex min-h-[44px] cursor-pointer items-start gap-3 py-2.5', className)}>
      <input id={fieldId} type="checkbox" className="blp-check" {...props} />
      <span className="blp-text">{label}</span>
    </label>
  )
}

/** Label and value pairs, stacked on phones and side by side from 640px. */
export function Facts({ items }: { items: { label: string; value: React.ReactNode }[] }) {
  return (
    <dl className="blp-rows">
      {items.map((item) => (
        <div key={item.label} className="blp-row sm:grid-cols-[11rem_minmax(0,1fr)]">
          <dt className="bl-label pt-[3px]">{item.label}</dt>
          <dd className="blp-text min-w-0 break-words">{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Progress({ value, label }: { value: number; label: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(value)))
  return (
    <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={label} className="blp-progress">
      <i style={{ width: `${pct}%` }} />
    </div>
  )
}
