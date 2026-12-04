'use client'

import { useEffect, useRef } from 'react'
import { useFormState, useFormStatus } from 'react-dom'
import { Button, type ButtonProps } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export type FormState = { error?: string; ok?: string }
export type FormAction = (state: FormState, data: FormData) => Promise<FormState>

/**
 * A form bound to a server action. The result line sits in reserved space
 * under the fields, so showing a message never shifts the layout.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnOk = false,
  messageClassName,
}: {
  action: FormAction
  children: React.ReactNode
  className?: string
  /** clear the fields after a successful save (for "add another" forms) */
  resetOnOk?: boolean
  messageClassName?: string
}) {
  const [state, formAction] = useFormState(action, {})
  const ref = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (state.ok && resetOnOk) ref.current?.reset()
  }, [state, resetOnOk])

  return (
    <form ref={ref} action={formAction} className={className} noValidate={false}>
      {children}
      <p className={cn('blp-help', messageClassName)} data-tone={state.error ? 'error' : undefined} role={state.error ? 'alert' : 'status'} aria-live="polite">
        {state.error ?? state.ok ?? ' '}
      </p>
    </form>
  )
}

export function Submit({ children, pending = 'Working', ...props }: ButtonProps & { pending?: string }) {
  const status = useFormStatus()
  // While the action runs the button stays focusable (a disabled button
  // drops keyboard focus to the top of the page); a second press does nothing.
  return (
    <Button
      type="submit"
      aria-busy={status.pending}
      aria-disabled={status.pending || undefined}
      {...props}
      className={cn(props.className, status.pending && 'pointer-events-none opacity-60')}
      onClick={(event) => {
        if (status.pending) event.preventDefault()
        else props.onClick?.(event)
      }}
    >
      {status.pending ? pending : children}
    </Button>
  )
}

/** A small action that needs a second click to confirm (remove, cancel). */
export function ConfirmSubmit({ children, confirm, ...props }: ButtonProps & { confirm: string }) {
  const status = useFormStatus()
  const armed = useRef(false)
  const ref = useRef<HTMLButtonElement>(null)
  return (
    <Button
      ref={ref}
      type="submit"
      variant="ghost"
      size="sm"
      disabled={status.pending}
      onClick={(event) => {
        if (armed.current) return
        event.preventDefault()
        armed.current = true
        if (ref.current) ref.current.textContent = confirm
        window.setTimeout(() => {
          armed.current = false
          if (ref.current) ref.current.textContent = typeof children === 'string' ? children : ''
        }, 4000)
      }}
      {...props}
    >
      {children}
    </Button>
  )
}
