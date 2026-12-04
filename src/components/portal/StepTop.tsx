'use client'

import { useEffect, useRef } from 'react'

/**
 * Onboarding moves from step to step on one address, so the browser keeps
 * its scroll position. This puts the reader at the top of each new step and
 * moves focus to its heading (so a screen reader announces it). An instant
 * jump on a person's own action, not an animation.
 */
export function StepHeading({ step, children }: { step: string; children: React.ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    window.scrollTo(0, 0)
    ref.current?.focus({ preventScroll: true })
  }, [step])
  return (
    <h1 ref={ref} tabIndex={-1} className="bl-h3 outline-none">
      {children}
    </h1>
  )
}
