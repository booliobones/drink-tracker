import { startOfWeek, format, differenceInCalendarDays } from 'date-fns'
import { effectiveDay } from './dayBoundary'

// Only weeks the person was actually logging count: from the week of their first drink up to now.
// Averages are per 7 days actually elapsed: a week in progress (or the partial first week, or a week
// clipped by a month edge) counts as the fraction of a week it covers. "Lightest" skips the week in progress.
export function reportStats(weeks, drinks, limit, now = new Date()) {
  const firstDay = new Date(Math.min(...drinks.map(d => effectiveDay(d.timestamp))))
  const firstWeek = startOfWeek(firstDay, { weekStartsOn: 1 })
  const today = effectiveDay(now)
  const currentWeek = startOfWeek(today, { weekStartsOn: 1 })
  const sinceStart = weeks.filter(w => w.weekStart >= firstWeek && w.weekStart <= currentWeek)
  const completed = sinceStart.filter(w => w.weekStart < currentWeek)

  const inCountedWeek = d => {
    const t = effectiveDay(d.timestamp)
    return sinceStart.some(w => t >= w.start && t <= w.end)
  }
  const daysCounted = sinceStart.reduce((sum, w) => {
    const from = w.start > firstDay ? w.start : firstDay
    const to = w.end < today ? w.end : today
    return sum + Math.max(0, differenceInCalendarDays(to, from) + 1)
  }, 0)
  const weeksElapsed = daysCounted / 7

  const drinkingDays = new Set(drinks.filter(inCountedWeek).map(d => format(effectiveDay(d.timestamp), 'yyyy-MM-dd'))).size

  return {
    avg: weeksElapsed ? sinceStart.reduce((s, w) => s + w.total, 0) / weeksElapsed : null,
    lightest: completed.length ? completed.reduce((b, w) => (w.total < b.total ? w : b)) : null,
    heaviest: weeks.length ? weeks.reduce((b, w) => (w.total > b.total ? w : b)) : null,
    overLimit: sinceStart.filter(w => w.total > limit).length,
    weeksSinceStart: sinceStart.length,
    completedWeeks: completed.length,
    drinkingDays,
    daysPerWeek: weeksElapsed ? drinkingDays / weeksElapsed : null,
    daysCounted,
  }
}
