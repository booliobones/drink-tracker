// Weekly recap: the math behind the Monday card. Pure functions, so they're easy to test.
import { startOfWeek, addDays, format, differenceInCalendarDays } from 'date-fns'
import { effectiveDay } from './dayBoundary'
import { badgesForYear } from './badges'
import { HOF_RECORDS } from './hof'

const ymd = d => format(d, 'yyyy-MM-dd')
const monday = d => startOfWeek(d, { weekStartsOn: 1 })

// The week the recap is about: last Mon–Sun, by the 6am rule. key is its Monday, e.g. '2026-12-21'.
export function recapWeek(now = new Date()) {
  const mon = addDays(monday(effectiveDay(now)), -7)
  const sun = addDays(mon, 6)
  return { mon, sun, key: ymd(mon), start: ymd(mon), end: ymd(sun) }
}

// Due once per week per phone, and only for someone who had started logging by the end of that week.
export function recapDue(drinks, seenKey, now = new Date()) {
  const { sun, key } = recapWeek(now)
  if (seenKey === key || !drinks.length) return false
  return drinks.some(d => effectiveDay(d) <= sun)
}

// Your own week: total, nights out, vs. your usual (average of up to 4 earlier weeks since you
// started), over/under your limit, top drink type and biggest night.
export function myWeek(drinks, { mon, sun }, limit) {
  const days = drinks.map(d => ({ type: d.type, day: effectiveDay(d) }))
  const inWeek = days.filter(d => d.day >= mon && d.day <= sun)
  const perNight = new Map(), perType = {}
  for (const d of inWeek) {
    const k = ymd(d.day)
    perNight.set(k, { day: d.day, n: (perNight.get(k)?.n || 0) + 1 })
    perType[d.type] = (perType[d.type] || 0) + 1
  }
  const first = days.length ? monday(new Date(Math.min(...days.map(d => d.day)))) : null
  const earlier = []
  for (let i = 1; i <= 4; i++) {
    const m = addDays(mon, -7 * i)
    if (!first || m < first) break
    earlier.push(days.filter(d => d.day >= m && d.day <= addDays(m, 6)).length)
  }
  const usual = earlier.length ? Math.round(earlier.reduce((a, b) => a + b, 0) / earlier.length) : null
  const biggest = [...perNight.values()].sort((a, b) => b.n - a.n || a.day - b.day)[0] || null
  const topType = Object.entries(perType).sort((a, b) => b[1] - a[1])[0]?.[0] || null
  return {
    total: inWeek.length, nights: perNight.size, usual, limit,
    over: limit > 0 && inWeek.length > limit, topType,
    biggest: biggest && { label: format(biggest.day, 'EEE'), n: biggest.n },
  }
}

// Secret badges earned during the week (other badges are left out on purpose).
export function secretsInWeek(drinks, { mon, sun }, limit, now = new Date()) {
  const out = []
  for (const year of new Set([mon.getFullYear(), sun.getFullYear()])) {
    for (const b of badgesForYear(drinks, year, { limit, now }).badges) {
      if (b.secret && b.earned && differenceInCalendarDays(b.earned, mon) >= 0 && differenceInCalendarDays(sun, b.earned) >= 0 && !out.some(o => o.id === b.id)) out.push(b)
    }
  }
  return out
}

// Group lists. Degenerates: most drinks, at least 1. Abstainers: fewest drinks among active members
// (same 30-day rule as the sober Board), so quiet accounts don't win with 0. Ties by name.
export function groupLists(board, extras) {
  const active = new Set((extras || []).filter(e => e.active).map(e => e.user_id))
  const rows = (board || []).map(r => ({ ...r, total: Number(r.total) }))
  const byName = (a, b) => a.display_name.localeCompare(b.display_name)
  return {
    degenerates: rows.filter(r => r.total > 0).sort((a, b) => b.total - a.total || byName(a, b)).slice(0, 3),
    abstainers: rows.filter(r => active.has(r.user_id)).sort((a, b) => a.total - b.total || byName(a, b)).slice(0, 3),
  }
}

// Hall of Fame records whose current holder set them during the week (by the record's end date).
// Weeks won is skipped: it would "change" every week someone keeps winning.
export function hofInWeek(rows, { start, end }) {
  return HOF_RECORDS.flatMap(rec => {
    const r = (rows || []).find(x => x.record === rec.id && Number(x.rank) === 1)
    if (!r || rec.id === 'crowns' || r.end_date < start || r.end_date > end) return []
    return [{ ...rec, name: r.display_name, user_id: r.user_id, value: rec.id === 'jump' ? `+${r.value}` : r.value }]
  })
}
