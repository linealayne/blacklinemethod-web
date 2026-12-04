'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { dayTotals, emptyFood, emptyMeal, mealTotals, totalsText, type Food, type MealPlanContent, type PlanDay } from '@/lib/portal/meals'

const MACROS: { key: 'calories' | 'protein' | 'carbs' | 'fat'; label: string }[] = [
  { key: 'calories', label: 'kcal' },
  { key: 'protein', label: 'Protein' },
  { key: 'carbs', label: 'Carbs' },
  { key: 'fat', label: 'Fat' },
]

const small = 'bl-label inline-flex min-h-[44px] items-center transition-colors duration-600 hover:text-offwhite'

/**
 * Builds a structured plan: days, meals, foods and macros, with totals that
 * add up as you type. The whole plan travels to the server as one JSON
 * field named `content`, where it is cleaned before it is saved.
 */
export function MealPlanEditor({ initial }: { initial: MealPlanContent }) {
  const [days, setDays] = useState<PlanDay[]>(initial.days)
  const [open, setOpen] = useState(0)

  const update = (fn: (draft: PlanDay[]) => void) =>
    setDays((current) => {
      const draft: PlanDay[] = JSON.parse(JSON.stringify(current))
      fn(draft)
      return draft
    })

  const setFood = (d: number, m: number, f: number, patch: Partial<Food>) => update((draft) => Object.assign(draft[d].meals[m].foods[f], patch))
  const number = (value: string) => (value.trim() === '' || Number.isNaN(Number(value)) ? null : Number(value))

  return (
    <div>
      <input type="hidden" name="content" value={JSON.stringify({ days })} />

      <div className="blp-tabs mb-5" role="tablist" aria-label="Days">
        {days.map((day, d) => (
          <button key={d} type="button" role="tab" aria-selected={open === d} aria-current={open === d ? 'page' : undefined} className="blp-tab" onClick={() => setOpen(d)}>
            {day.name || `Day ${d + 1}`}
          </button>
        ))}
        <button
          type="button"
          className="blp-tab text-offwhite"
          onClick={() => {
            update((draft) => draft.push({ name: `Day ${draft.length + 1}`, meals: [] }))
            setOpen(days.length)
          }}
        >
          + Day
        </button>
      </div>

      {days.map((day, d) =>
        d !== open ? null : (
          <div key={d} role="tabpanel">
            <div className="grid items-end gap-x-6 gap-y-2 sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]">
              <div>
                <label htmlFor={`day-${d}`} className="mb-0 block font-sans text-[10px] uppercase tracking-[0.2em] text-label">
                  Day name
                </label>
                <Input id={`day-${d}`} value={day.name} onChange={(e) => update((draft) => void (draft[d].name = e.target.value))} />
              </div>
              <p className="blp-dim pb-3" aria-live="polite">
                Day total: <span className="text-offwhite">{totalsText(dayTotals(day))}</span>. Protein, carbs and fat are in grams.
              </p>
            </div>

            <div className="mt-6 space-y-5">
              {day.meals.map((meal, m) => (
                <div key={m} className="border border-hairline">
                  <div className="grid gap-x-6 border-b border-hairline px-4 pt-3 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-end">
                    <div>
                      <label htmlFor={`meal-${d}-${m}`} className="block font-sans text-[10px] uppercase tracking-[0.2em] text-label">
                        Meal
                      </label>
                      <Input id={`meal-${d}-${m}`} value={meal.name} placeholder="Breakfast" onChange={(e) => update((draft) => void (draft[d].meals[m].name = e.target.value))} />
                    </div>
                    <div>
                      <label htmlFor={`time-${d}-${m}`} className="mt-3 block font-sans text-[10px] uppercase tracking-[0.2em] text-label sm:mt-0">
                        Time
                      </label>
                      <Input id={`time-${d}-${m}`} value={meal.time} placeholder="7:30 am" onChange={(e) => update((draft) => void (draft[d].meals[m].time = e.target.value))} />
                    </div>
                    <button type="button" className={small} onClick={() => update((draft) => void draft[d].meals.splice(m, 1))}>
                      Remove meal
                    </button>
                  </div>

                  <div className="divide-y divide-hairline">
                    {meal.foods.map((food, f) => (
                      <div key={f} className="grid gap-x-4 px-4 py-2 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,2.4fr)_auto] lg:items-end">
                        <div className="min-w-0">
                          <label htmlFor={`fn-${d}-${m}-${f}`} className="block font-sans text-[10px] uppercase tracking-[0.2em] text-label">
                            Food
                          </label>
                          <Input id={`fn-${d}-${m}-${f}`} value={food.name} onChange={(e) => setFood(d, m, f, { name: e.target.value })} />
                        </div>
                        <div className="min-w-0">
                          <label htmlFor={`fa-${d}-${m}-${f}`} className="mt-2 block font-sans text-[10px] uppercase tracking-[0.2em] text-label lg:mt-0">
                            Amount
                          </label>
                          <Input id={`fa-${d}-${m}-${f}`} value={food.amount} placeholder="6 oz" onChange={(e) => setFood(d, m, f, { amount: e.target.value })} />
                        </div>
                        <div className="mt-2 grid min-w-0 grid-cols-4 gap-x-3 lg:mt-0">
                          {MACROS.map((macro) => (
                            <div key={macro.key} className="min-w-0">
                              <label htmlFor={`${macro.key}-${d}-${m}-${f}`} className="block truncate font-sans text-[10px] uppercase tracking-[0.1em] text-label">
                                {macro.label}
                              </label>
                              <Input
                                id={`${macro.key}-${d}-${m}-${f}`}
                                inputMode="decimal"
                                value={food[macro.key] ?? ''}
                                onChange={(e) => setFood(d, m, f, { [macro.key]: number(e.target.value) })}
                              />
                            </div>
                          ))}
                        </div>
                        <button type="button" className={small} aria-label={`Remove ${food.name || 'food'}`} onClick={() => update((draft) => void draft[d].meals[m].foods.splice(f, 1))}>
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-x-6 border-t border-hairline px-4">
                    <button type="button" className={`${small} text-offwhite`} onClick={() => update((draft) => void draft[d].meals[m].foods.push(emptyFood()))}>
                      + Food
                    </button>
                    <p className="blp-dim py-2">{totalsText(mealTotals(meal))}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button type="button" variant="ghost" size="sm" onClick={() => update((draft) => void draft[d].meals.push(emptyMeal()))}>
                Add meal
              </Button>
              {days.length > 1 && day.meals.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    update((draft) => {
                      draft.forEach((other, i) => {
                        if (i !== d) other.meals = JSON.parse(JSON.stringify(draft[d].meals))
                      })
                    })
                  }
                >
                  Copy this day to every day
                </Button>
              )}
              {days.length > 1 && (
                <button
                  type="button"
                  className={small}
                  onClick={() => {
                    update((draft) => void draft.splice(d, 1))
                    setOpen(Math.max(0, d - 1))
                  }}
                >
                  Remove this day
                </button>
              )}
            </div>
          </div>
        )
      )}
    </div>
  )
}
