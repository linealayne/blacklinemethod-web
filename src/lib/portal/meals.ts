/**
 * A structured meal plan: days, each with meals, each with foods and their
 * macros. Stored as JSON in meal_plans.content. Everything is cleaned on
 * the way in, so what is saved always has this exact shape.
 */
export interface Food {
  name: string
  amount: string
  calories: number | null
  protein: number | null
  carbs: number | null
  fat: number | null
}
export interface Meal {
  name: string
  time: string
  foods: Food[]
}
export interface PlanDay {
  name: string
  meals: Meal[]
}
export interface MealPlanContent {
  days: PlanDay[]
}

export const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export const emptyFood = (): Food => ({ name: '', amount: '', calories: null, protein: null, carbs: null, fat: null })
export const emptyMeal = (name = ''): Meal => ({ name, time: '', foods: [emptyFood()] })
export const emptyWeek = (): MealPlanContent => ({ days: WEEK.map((name) => ({ name, meals: [] })) })

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '')
const macro = (value: unknown) => {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 && n < 100000 ? Math.round(n * 10) / 10 : null
}

export function cleanContent(raw: unknown): MealPlanContent {
  const days = Array.isArray((raw as MealPlanContent | null)?.days) ? (raw as MealPlanContent).days : []
  return {
    days: days.slice(0, 14).map((day) => ({
      name: text(day?.name, 40),
      meals: (Array.isArray(day?.meals) ? day.meals : []).slice(0, 12).map((meal) => ({
        name: text(meal?.name, 60),
        time: text(meal?.time, 30),
        foods: (Array.isArray(meal?.foods) ? meal.foods : [])
          .slice(0, 30)
          .map((food) => ({
            name: text(food?.name, 120),
            amount: text(food?.amount, 60),
            calories: macro(food?.calories),
            protein: macro(food?.protein),
            carbs: macro(food?.carbs),
            fat: macro(food?.fat),
          }))
          .filter((food) => food.name.trim() !== '' || food.calories !== null),
      })),
    })),
  }
}

export interface Totals {
  calories: number
  protein: number
  carbs: number
  fat: number
}

const add = (a: Totals, f: Food): Totals => ({
  calories: a.calories + (f.calories ?? 0),
  protein: a.protein + (f.protein ?? 0),
  carbs: a.carbs + (f.carbs ?? 0),
  fat: a.fat + (f.fat ?? 0),
})
const ZERO: Totals = { calories: 0, protein: 0, carbs: 0, fat: 0 }

export const mealTotals = (meal: Meal) => meal.foods.reduce(add, ZERO)
export const dayTotals = (day: PlanDay) => day.meals.flatMap((m) => m.foods).reduce(add, ZERO)
export const round = (n: number) => String(Math.round(n))
export const totalsText = (t: Totals) => `${round(t.calories)} kcal · ${round(t.protein)} g protein · ${round(t.carbs)} g carbs · ${round(t.fat)} g fat`
