'use client'

import { useEffect, useRef, useState } from 'react'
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
  onSend,
}: {
  action: FormAction
  children: React.ReactNode
  className?: string
  /** clear the fields after a successful save (for "add another" forms) */
  resetOnOk?: boolean
  messageClassName?: string
  /** called as the form is sent, for showing the result before the server confirms it */
  onSend?: (data: FormData) => void
}) {
  const [state, formAction] = useFormState(action, {})
  const ref = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (state.ok && resetOnOk) ref.current?.reset()
  }, [state, resetOnOk])

  return (
    <form
      ref={ref}
      action={
        onSend
          ? (data: FormData) => {
              onSend(data)
              formAction(data)
            }
          : formAction
      }
      className={className}
      noValidate={false}
    >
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
export function ConfirmSubmit({ children, confirm, pending = 'Removing', ...props }: ButtonProps & { confirm: string; pending?: string }) {
  const status = useFormStatus()
  const [armed, setArmed] = useState(false)

  useEffect(() => {
    if (!armed) return
    const timer = window.setTimeout(() => setArmed(false), 4000)
    return () => window.clearTimeout(timer)
  }, [armed])

  return (
    <Button
      type="submit"
      variant="ghost"
      size="sm"
      data-removes=""
      {...props}
      aria-busy={status.pending}
      aria-disabled={status.pending || undefined}
      className={cn(props.className, status.pending && 'pointer-events-none opacity-60')}
      onClick={(event) => {
        if (status.pending || !armed) event.preventDefault()
        if (!status.pending && !armed) setArmed(true)
      }}
    >
      {status.pending ? pending : armed ? confirm : children}
    </Button>
  )
}
