/** How far a goal is from start to target, 0 to 100, or null without numbers. */
export function goalProgress(goal: { start_value: number | null; target_value: number | null; current_value: number | null }) {
  const { start_value: start, target_value: target, current_value: current } = goal
  if (target === null || current === null) return null
  const from = start ?? 0
  if (Number(target) === Number(from)) return Number(current) === Number(target) ? 100 : 0
  const pct = ((Number(current) - Number(from)) / (Number(target) - Number(from))) * 100
  return Math.max(0, Math.min(100, Math.round(pct)))
}
