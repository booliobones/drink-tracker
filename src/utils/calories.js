import { effectiveDay } from './dayBoundary'

export const CALORIES_BY_TYPE = {
  beer: 150,
  wine: 125,
  cocktail: 200,
  shot: 100,
}

// Standard pours, in fluid ounces.
export const OUNCES_BY_TYPE = { beer: 12, wine: 5, cocktail: 6, shot: 1.5 }

export function totalCalories(drinks) {
  return drinks.reduce((sum, d) => sum + (CALORIES_BY_TYPE[d.type] || 0), 0)
}

export function caloriesThisYear(drinks, now = new Date()) {
  const year = effectiveDay(now).getFullYear()
  return totalCalories(drinks.filter(d => effectiveDay(d).getFullYear() === year))
}

const DAILY_CALORIES = 2000

export function caloriesToDaysOfFood(calories) {
  return calories / DAILY_CALORIES
}
