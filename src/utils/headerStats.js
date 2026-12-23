import { differenceInCalendarDays, format, getDaysInYear, startOfYear } from 'date-fns'
import { effectiveDay } from './dayBoundary'
import { totalCalories, caloriesToDaysOfFood } from './calories'

// Standard pours, in fluid ounces.
const OUNCES_BY_TYPE = { beer: 12, wine: 5, cocktail: 6, shot: 1.5 }
const OUNCES_PER_GALLON = 128
// Pace swings wildly in the first couple of weeks of a year, so it waits until then.
const PACE_MIN_DAYS = 14

const fmt = n => Math.round(n).toLocaleString()

// Each stat: { id, value, unit, caption }. Stats that don't make sense yet are left out.
export function headerStats(drinks, now = new Date()) {
  const today = effectiveDay(now)
  const year = today.getFullYear()
  const yearStart = startOfYear(today)
  const daysSoFar = differenceInCalendarDays(today, yearStart) + 1
  const thisYear = drinks.filter(d => effectiveDay(d.timestamp).getFullYear() === year)
  const n = thisYear.length
  const stats = []

  const calories = totalCalories(thisYear)
  stats.push({
    id: 'calories', value: fmt(calories), unit: 'cal this year',
    caption: `About ${caloriesToDaysOfFood(calories).toFixed(1)} days of food (at 2,000 cal/day)`,
  })

  const gallons = thisYear.reduce((s, d) => s + (OUNCES_BY_TYPE[d.type] || 0), 0) / OUNCES_PER_GALLON
  const jugs = Math.round(gallons)
  stats.push({
    id: 'volume', value: `≈ ${gallons.toFixed(1)}`, unit: 'gallons of drinks',
    caption: `That's ${jugs} gallon milk jug${jugs === 1 ? '' : 's'} this year`,
  })

  const drinkingDays = new Set(thisYear.map(d => format(effectiveDay(d.timestamp), 'yyyy-MM-dd'))).size
  stats.push({
    id: 'days', value: `${drinkingDays}`, unit: `of ${daysSoFar} days`,
    caption: `Drank on ${Math.round((drinkingDays / daysSoFar) * 100)}% of days this year`,
  })

  if (drinks.length) {
    const last = drinks.reduce((m, d) => (d.timestamp > m.timestamp ? d : m))
    const lastDay = effectiveDay(last.timestamp)
    const since = Math.max(0, differenceInCalendarDays(today, lastDay))
    const tonight = drinks.filter(d => effectiveDay(d.timestamp).getTime() === today.getTime()).length
    stats.push({
      id: 'since', value: `${since}`, unit: since === 1 ? 'day since last drink' : 'days since last drink',
      caption: since === 0 ? `${tonight} drink${tonight === 1 ? '' : 's'} so far today` : `Last drink: ${format(lastDay, 'EEE, MMM d')}`,
    })
  }

  if (daysSoFar >= PACE_MIN_DAYS && n > 0) {
    stats.push({
      id: 'pace', value: fmt((n / daysSoFar) * getDaysInYear(today)), unit: `drinks on pace for ${year}`,
      caption: `${fmt(n)} so far, about ${(n / daysSoFar).toFixed(1)} a day`,
    })
  }

  return stats
}
