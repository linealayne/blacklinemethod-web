import { addDays, day, today, weekStart, WEEKDAYS } from './format'

/**
 * When the weekly check-in is due. A week runs Monday to Sunday and has one
 * check-in; `checkinDay` (0 = Sunday) is the day the coach expects it.
 */
export function checkinDue(checkinDay: number, submittedThisWeek: boolean) {
  const monday = weekStart()
  const offset = (checkinDay + 6) % 7 // Monday = 0 ... Sunday = 6
  const due = addDays(monday, offset)
  const now = today()
  if (submittedThisWeek) {
    const next = addDays(due, 7)
    return { state: 'done' as const, text: `Sent for this week. The next one is due ${WEEKDAYS[checkinDay]}, ${day(next, { year: undefined })}.` }
  }
  if (due === now) return { state: 'due' as const, text: 'Due today.' }
  if (due > now) return { state: 'upcoming' as const, text: `Due ${WEEKDAYS[checkinDay]}, ${day(due, { year: undefined })}.` }
  return { state: 'late' as const, text: `Was due ${WEEKDAYS[checkinDay]}, ${day(due, { year: undefined })}. Send it when you can.` }
}
