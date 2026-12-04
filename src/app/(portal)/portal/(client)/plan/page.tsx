import type { Metadata } from 'next'
import { requireClient } from '@/lib/portal/auth'
import { fileHref } from '@/lib/portal/audit'
import { day, num, weekday, WEEKDAYS } from '@/lib/portal/format'
import { goalProgress } from '@/lib/portal/goals'
import { cleanContent, dayTotals, mealTotals, totalsText, type PlanDay } from '@/lib/portal/meals'
import { Empty, Page, Panel, Progress, Status, TextLink } from '@/components/portal/ui'

export const metadata: Metadata = { title: 'My plan' }

function DayMeals({ plan }: { plan: PlanDay }) {
  if (plan.meals.length === 0) return <Empty>No meals set for this day.</Empty>
  return (
    <div className="blp-rows">
      {plan.meals.map((meal, i) => (
        <div key={i} className="blp-row grid-cols-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <p className="blp-strong">{meal.name || `Meal ${i + 1}`}</p>
            {meal.time && <p className="bl-label">{meal.time}</p>}
          </div>
          <ul className="mt-1 space-y-1">
            {meal.foods.map((food, f) => (
              <li key={f} className="blp-text flex flex-wrap justify-between gap-x-4">
                <span className="min-w-0 break-words">
                  {food.name}
                  {food.amount ? <span className="text-body-dim"> · {food.amount}</span> : null}
                </span>
                {food.calories !== null && <span className="blp-dim tabular-nums">{num(food.calories)} kcal</span>}
              </li>
            ))}
          </ul>
          <p className="blp-dim mt-1">{totalsText(mealTotals(meal))}</p>
        </div>
      ))}
    </div>
  )
}

export default async function ClientPlan() {
  const { client, supabase } = await requireClient()
  const [{ data: mealPlan }, { data: protocol }, { data: goals }] = await Promise.all([
    supabase.from('meal_plans').select('*').eq('client_id', client.id).eq('status', 'active').order('updated_at', { ascending: false }).limit(1).maybeSingle(),
    supabase.from('protocols').select('*').eq('client_id', client.id).eq('active', true).order('position').order('created_at'),
    supabase.from('goals').select('*').eq('client_id', client.id).in('status', ['active', 'achieved']).order('status').order('due_date', { ascending: true, nullsFirst: false }),
  ])

  const days = mealPlan?.kind === 'structured' ? cleanContent(mealPlan.content).days : []
  const todayName = WEEKDAYS[weekday()]
  const todayIndex = Math.max(0, days.findIndex((d) => d.name.trim().toLowerCase() === todayName.toLowerCase()))
  const todayPlan = days[todayIndex]
  const rest = days.filter((_, i) => i !== todayIndex)
  const supplements = (protocol ?? []).filter((p) => p.kind === 'supplement')
  const lifestyle = (protocol ?? []).filter((p) => p.kind === 'lifestyle')

  return (
    <Page label="My plan" title="Your plan.">
      {/* ----- Meal plan: today first, then the week ----- */}
      {!mealPlan ? (
        <Panel title="Meal plan" flush>
          <Empty>No meal plan yet. It appears here when your coach shares it.</Empty>
        </Panel>
      ) : (
        <>
          {mealPlan.coach_note && (
            <Panel title={mealPlan.title}>
              <p className="bl-label mb-1">From your coach</p>
              <p className="blp-text whitespace-pre-wrap break-words">{mealPlan.coach_note}</p>
            </Panel>
          )}
          {mealPlan.kind === 'pdf' && mealPlan.pdf_path ? (
            <Panel title={`Meal plan · ${mealPlan.title}`}>
              <TextLink href={fileHref('documents', mealPlan.pdf_path)} external>
                Open your meal plan
              </TextLink>
            </Panel>
          ) : todayPlan ? (
            <>
              <Panel title={`Today · ${todayPlan.name || todayName}`} flush>
                <DayMeals plan={todayPlan} />
                {todayPlan.meals.length > 0 && (
                  <p className="blp-dim border-t border-hairline px-5 py-3 md:px-6">
                    Day total: <span className="text-offwhite">{totalsText(dayTotals(todayPlan))}</span>
                  </p>
                )}
              </Panel>
              {rest.length > 0 && (
                <section>
                  <h2 className="bl-label bl-label-strong mb-4">The rest of the week</h2>
                  <div className="space-y-3">
                    {rest.map((d, i) => (
                      <details key={i} className="blp-panel group">
                        <summary className="flex min-h-[56px] cursor-pointer list-none flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3 md:px-6">
                          <span className="blp-strong">{d.name || `Day ${i + 1}`}</span>
                          <span className="blp-dim">{d.meals.length ? totalsText(dayTotals(d)) : 'No meals set'}</span>
                        </summary>
                        <div className="border-t border-hairline">
                          <DayMeals plan={d} />
                        </div>
                      </details>
                    ))}
                  </div>
                </section>
              )}
            </>
          ) : (
            <Panel title="Meal plan" flush>
              <Empty>Your meal plan has no days yet.</Empty>
            </Panel>
          )}
        </>
      )}

      {/* ----- Protocol ----- */}
      <div className="grid gap-8 lg:grid-cols-2">
        <Panel title="Supplements" flush>
          {supplements.length === 0 ? (
            <Empty>Nothing listed.</Empty>
          ) : (
            <div className="blp-rows">
              {supplements.map((item) => (
                <div key={item.id} className="blp-row grid-cols-1">
                  <p className="blp-strong break-words">{item.name}</p>
                  <p className="blp-dim">{[item.dose, item.timing].filter(Boolean).join(' · ') || 'As discussed with your coach'}</p>
                  {item.notes && <p className="blp-text whitespace-pre-wrap break-words">{item.notes}</p>}
                </div>
              ))}
            </div>
          )}
        </Panel>
        <Panel title="Lifestyle" flush>
          {lifestyle.length === 0 ? (
            <Empty>Nothing listed.</Empty>
          ) : (
            <div className="blp-rows">
              {lifestyle.map((item) => (
                <div key={item.id} className="blp-row grid-cols-1">
                  <p className="blp-strong break-words">{item.name}</p>
                  {item.timing && <p className="blp-dim">{item.timing}</p>}
                  {item.notes && <p className="blp-text whitespace-pre-wrap break-words">{item.notes}</p>}
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {/* ----- Goals ----- */}
      <Panel title="Goals" flush>
        {!goals?.length ? (
          <Empty>No goals set yet.</Empty>
        ) : (
          <div className="blp-rows">
            {goals.map((goal) => {
              const pct = goalProgress(goal)
              return (
                <div key={goal.id} className="blp-row grid-cols-[minmax(0,1fr)_auto]">
                  <p className="blp-strong break-words">{goal.title}</p>
                  <Status tone={goal.status === 'achieved' ? 'warn' : 'live'}>{goal.status}</Status>
                  <p className="blp-dim col-span-2">
                    {goal.target_value !== null ? `${num(goal.current_value) || 'No reading yet'} of ${num(goal.target_value)} ${goal.unit ?? ''}` : ''}
                    {goal.due_date ? `${goal.target_value !== null ? ' · ' : ''}by ${day(goal.due_date)}` : ''}
                  </p>
                  {goal.description && <p className="blp-text col-span-2 whitespace-pre-wrap break-words">{goal.description}</p>}
                  {pct !== null && (
                    <div className="col-span-2 mt-2">
                      <Progress value={pct} label={`${goal.title}: ${pct}% of the way`} />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Panel>

      <p className="blp-dim max-w-[44rem]">Your plan is coaching guidance, not medical advice. Keep taking anything your physician has prescribed, and talk to them before changing it.</p>
    </Page>
  )
}
