import { addDays, differenceInCalendarDays, format, startOfWeek } from 'date-fns'
import { effectiveDay, wallClock } from './dayBoundary'

// Personal badges, calculated on the phone from the drinks it has. Everything resets each calendar
// year; past years are kept for the trophy shelf. "Night" means the effective day (6am cutoff).

export const TRACKS = [
  { id: 'alcoholic', emoji: '🍺', name: 'Alcoholic', how: 'Total drinks this year', unit: 'drinks', levels: [
    [100, "Good ol' fashioned fun"],
    [300, "Getting your money's worth"],
    [600, 'More than the average American adult has in a year'],
    [1000, "You're quite good at this"],
    [1500, 'Consider setting a limit in Settings'],
  ] },
  { id: 'volume', emoji: '📅', name: 'Volume Shooter', how: 'Days with at least one drink this year', unit: 'drinking days', levels: [
    [52, 'Once a week, restrained yet social'],
    [104, 'Twice a week, every week'],
    [183, 'Boy stop'],
    [250, "If you're reading this it's too late"],
  ] },
  { id: 'dimaggio', emoji: '⚾', name: 'Joe DiMaggio', how: 'Your longest run of drinking days in a row', unit: 'days in a row', best: true, levels: [
    [4, 'Long weekend fun'],
    [7, 'In between jobs?'],
    [14, 'Please no'],
    [30, 'Call 212-647-1680 (NYC) or 1-800-662-4357 (national)'],
    [56, "Joltin' Joe would be proud. Concerned, but proud."],
  ] },
  { id: 'camel', emoji: '🐫', name: 'Camel', how: 'Your longest run of dry days in a row', unit: 'dry days in a row', best: true, levels: [
    [7, 'Feels good right? The energy and zest for life'],
    [14, 'Clarity or boredom?'],
    [30, 'Dry January? Gonna keep it going?'],
    [90, 'Midlife crisis alert'],
  ] },
  { id: 'shots', emoji: '🥃', name: 'Shot Caller', how: 'Shots this year', unit: 'shots', levels: [
    [25, 'Taking shots, literally'],
    [50, "Your liver's taking notes"],
    [100, 'Bold strategy'],
    [200, 'Your liver called. It wants to talk.'],
  ] },
  { id: 'rules', emoji: '😇', name: 'Rule Follower', how: 'Finished weeks at or under your weekly limit', unit: 'weeks within your limit', levels: [
    [4, 'A promising start'],
    [12, 'Three months of restraint'],
    [26, 'Half a year of good behavior'],
    [52, 'Look at you, following rules.'],
  ] },
]

export const BADGES = [
  // Listed easiest to hardest: locked badges show in this order.
  { id: 'mondays', emoji: '☕', name: 'Case of the Mondays', how: '3+ drinks on a Monday', caption: 'Mondays, am I right?' },
  { id: 'rainbow', emoji: '🌈', name: 'Taste the Rainbow', how: 'Beer, wine, cocktail and shot in one night', caption: 'Indecisive, or a connoisseur?' },
  { id: 'early', emoji: '🌅', name: 'Early Riser', how: '3 drinks between 6am and noon', caption: 'Mimosas count' },
  { id: 'mixologist', emoji: '🍸', name: 'Mixologist', how: '5 cocktails in a night', caption: 'Your bartender knows your name' },
  { id: 'psycho', emoji: '🔪', name: 'Psychopath', how: '5 shots in a night', caption: 'Who hurt you?' },
  { id: 'precision', emoji: '🎯', name: 'Precision Engineering', how: 'A week exactly at your limit', caption: 'Not one drink more' },
  { id: 'scaries', emoji: '😱', name: 'Sunday Scaries', how: '4 Sundays in a row', caption: 'Monday you is going to hate Sunday you' },
  { id: 'double', emoji: '🔟', name: 'Double Digits', how: '10+ drinks in a night', caption: 'Hydrate. Please.' },
  { id: 'nines', emoji: '🌭', name: '9/9/9', how: '9 beers in a night', caption: 'Nine beers. Nine. Beers.' },
  { id: 'winemom', emoji: '🍷', name: 'Wine Mom', how: '10 glasses of wine in a week', caption: "It's not a problem, it's self-care" },
  { id: 'hattrick', emoji: '🎩', name: 'Hat Trick', how: 'Three 5+ nights in one week', caption: 'A personal best nobody asked for' },
  { id: 'king', emoji: '👑', name: 'King of the Hill', how: 'Win a week on the Board', caption: 'Heavy is the head', needsAccount: true },
  { id: 'heathen', emoji: '😈', name: 'Heathen', how: 'Go past your weekly limit in one night', caption: 'A whole week, gone in a night' },
  { id: 'frat', emoji: '🏠', name: 'Frat Party', how: '20 beers in a week', caption: 'Rush week never ended' },
  { id: 'habit', emoji: '🔁', name: 'Creature of Habit', how: '50 of the same drink in a row', caption: 'Ever thought about branching out?' },
  { id: 'dd2', emoji: '🏀', name: 'Double-Double', how: '10+ of two drink types in one week', caption: 'Stuffing the stat sheet' },
  { id: 'dd3', emoji: '⛹️', name: 'Triple-Double', how: '10+ of three drink types in one week', caption: 'Westbrook would be proud' },
  { id: 'dd4', emoji: '🐐', name: 'Quadruple-Double', how: '10+ of all four drink types in one week', caption: 'Only four NBA players have ever done this' },
  // Secret: the name shows, but not how to earn it until you do.
  { id: 'headstart', emoji: '🎆', name: 'Head Start', how: 'A drink in the first hour of New Year\'s', caption: 'New year, same you', secret: true },
  { id: 'huo', emoji: '😤', name: 'The Huo', how: '3 shots within an hour', caption: 'Get angry. Channel your inner incel.', secret: true },
  { id: 'nakturnal', emoji: '🌙', name: 'Nak-turnal', how: '4 drinks between 1am and 6am', caption: 'Late night, when you need my love', secret: true },
  { id: 'fullhouse', emoji: '🃏', name: 'Rango Full House', how: '3 beers and 2 cocktails within an hour', caption: 'Got a little Babu in you?', secret: true },
  { id: 'bucket', emoji: '🪣', name: 'The Bucket', how: '15 nights of exactly 1 drink', caption: 'A responsible parent', secret: true },
  { id: 'neil', emoji: '👒', name: 'Neil Meal', how: 'Drinks in 10 different hours of one day', caption: 'Soho House → Deep Brooklyn → Blasket', secret: true },
  { id: 'comeback', emoji: '🧟', name: 'Comeback Kid', how: 'A drink after 30+ dry days', caption: "Well, that didn't last", secret: true },
  { id: 'billy', emoji: '🩸', name: 'Blackout Billy', how: '15 drinks in a night, 10 of them beers', caption: 'Are you leaking blood yet?', secret: true },
  { id: 'jonny', emoji: '💵', name: 'Jonny Cash', how: 'Top the Board 3 weeks in a row', caption: 'Got cash?', secret: true, needsAccount: true },
]

const key = d => format(d, 'yyyy-MM-dd')
const monday = d => startOfWeek(d, { weekStartsOn: 1 })
const levelOf = (value, levels) => levels.filter(([at]) => value >= at).length

// kingWeeks: Mondays (Date) of weeks this person won on the Board, or null if unknown (signed out).
export function badgesForYear(drinks, year, { limit, kingWeeks = null, now = new Date() } = {}) {
  const today = effectiveDay(now)
  const isCurrent = year === today.getFullYear()
  const yearStart = new Date(year, 0, 1)
  const yearEnd = new Date(year, 11, 31)
  const lastCompleteDay = isCurrent ? addDays(today, -1) : yearEnd

  // day: the night it counts toward. at: the clock where it was logged. ms: the real moment.
  const all = drinks.map(d => ({ ...d, day: effectiveDay(d), at: wallClock(d), ms: new Date(d.timestamp).getTime() }))
  const firstEver = all.length ? new Date(Math.min(...all.map(d => d.day))) : null
  const yd = all.filter(d => d.day.getFullYear() === year && d.day <= today).sort((a, b) => a.ms - b.ms)

  const nights = new Map() // key -> { date, n }
  for (const d of yd) {
    const k = key(d.day)
    if (!nights.has(k)) nights.set(k, { date: d.day, n: 0 })
    nights.get(k).n++
  }
  const nightList = [...nights.values()].sort((a, b) => a.date - b.date)

  // Streaks: best run of drinking days, and best run of dry days counted from the later of Jan 1 or
  // the first drink ever logged (days before someone started using the app aren't "dry").
  let bestStreak = 0, run = 0
  nightList.forEach((nt, i) => {
    run = i && differenceInCalendarDays(nt.date, nightList[i - 1].date) === 1 ? run + 1 : 1
    bestStreak = Math.max(bestStreak, run)
  })
  const earned = {}
  const earn = (id, date) => { if (!earned[id]) earned[id] = date }

  let bestDry = 0
  if (firstEver) {
    const dryStart = firstEver > yearStart ? firstEver : yearStart
    let prev = addDays(dryStart, -1)
    for (const nt of nightList) {
      if (nt.date < dryStart) continue
      const gap = differenceInCalendarDays(nt.date, prev) - 1
      bestDry = Math.max(bestDry, gap)
      if (gap >= 30) earn('comeback', nt.date)
      prev = nt.date
    }
    if (lastCompleteDay >= dryStart) bestDry = Math.max(bestDry, differenceInCalendarDays(lastCompleteDay, prev))
  }

  // Walk drinks in time order; badges are earned at the drink that crosses the threshold.
  const night = new Map(), week = new Map(), morning = new Map(), late = new Map()
  const HOUR = 60 * 60 * 1000
  let habitType = null, habitRun = 0
  // Best so far this year toward each count-based badge, for the "7 / 10" progress on locked ones.
  const best = {}
  const bump = (id, v) => { if (v > (best[id] || 0)) best[id] = v }
  yd.forEach((d, idx) => {
    const k = key(d.day), wk = key(monday(d.day))
    const nt = night.get(k) || { n: 0, beer: 0, wine: 0, cocktail: 0, shot: 0, types: new Set() }
    nt.n++; nt[d.type] = (nt[d.type] || 0) + 1; nt.types.add(d.type); night.set(k, nt)
    const w = week.get(wk) || { beer: 0, wine: 0, bigNights: 0 }
    w[d.type] = (w[d.type] || 0) + 1
    if (nt.n === 5) w.bigNights++
    week.set(wk, w)

    if (nt.types.size === 4) earn('rainbow', d.day)
    if (nt.beer >= 9) earn('nines', d.day)
    if (nt.shot >= 5) earn('psycho', d.day)
    if (nt.cocktail >= 5) earn('mixologist', d.day)
    if (nt.n >= 10) earn('double', d.day)
    if (limit > 0 && nt.n > limit) earn('heathen', d.day)
    if (w.beer >= 20) earn('frat', d.day)
    if (w.wine >= 10) earn('winemom', d.day)
    if (w.bigNights >= 3) earn('hattrick', d.day)
    const tens = ['beer', 'wine', 'cocktail', 'shot'].filter(t => w[t] >= 10).length
    if (tens >= 2) earn('dd2', d.day)
    if (tens >= 3) earn('dd3', d.day)
    if (tens >= 4) earn('dd4', d.day)
    if (d.day.getDay() === 1 && nt.n >= 3) earn('mondays', d.day)
    bump('rainbow', nt.types.size); bump('nines', nt.beer); bump('psycho', nt.shot); bump('mixologist', nt.cocktail)
    bump('double', nt.n); bump('heathen', nt.n); bump('frat', w.beer); bump('winemom', w.wine); bump('hattrick', w.bigNights)
    bump('dd2', tens); bump('dd3', tens); bump('dd4', tens)
    if (d.day.getDay() === 1) bump('mondays', nt.n)

    // 6am to noon on the clock: the morning after the cutoff, not the tail end of last night.
    const hour = d.at.getHours()
    if (hour >= 6 && hour < 12) {
      const m = (morning.get(k) || 0) + 1
      morning.set(k, m)
      if (m >= 3) earn('early', d.day)
      bump('early', m)
    }

    // Clock-based windows ending at this drink. yd is in time order, so look back from here.
    let shots = 0, beers = 0, cocktails = 0
    for (let j = idx; j >= 0 && d.ms - yd[j].ms <= HOUR; j--) {
      const e = yd[j]
      if (e.type === 'shot') shots++
      if (e.type === 'beer') beers++
      if (e.type === 'cocktail') cocktails++
    }
    if (shots >= 3) earn('huo', d.day)
    if (beers >= 3 && cocktails >= 2) earn('fullhouse', d.day)
    if (nt.n >= 15 && nt.beer >= 10) earn('billy', d.day)
    nt.hours = nt.hours || new Set(); nt.hours.add(hour)
    if (nt.hours.size >= 10) earn('neil', d.day)
    if (hour >= 1 && hour < 6) {
      const lk = format(d.at, 'yyyy-MM-dd'), c = (late.get(lk) || 0) + 1
      late.set(lk, c)
      if (c >= 4) earn('nakturnal', d.day)
    }

    habitRun = d.type === habitType ? habitRun + 1 : 1
    habitType = d.type
    if (habitRun >= 50) earn('habit', d.day)
    bump('habit', habitRun)
  })

  // Finished nights only: tonight could still turn into two.
  const oneDrinkNights = nightList.filter(nt => nt.n === 1 && nt.date <= lastCompleteDay)
  if (oneDrinkNights.length >= 15) earn('bucket', oneDrinkNights[14].date)

  const sundays = nightList.filter(nt => nt.date.getDay() === 0)
  let sundayRun = 0
  sundays.forEach((s, i) => {
    sundayRun = i && differenceInCalendarDays(s.date, sundays[i - 1].date) === 7 ? sundayRun + 1 : 1
    if (sundayRun >= 4) earn('scaries', s.date)
    bump('scaries', sundayRun)
  })

  // Finished weeks that belong to this year (by their Thursday), from when the person started logging.
  let weeksWithin = 0
  if (firstEver && limit > 0) {
    for (let mon = monday(firstEver > yearStart ? firstEver : yearStart); addDays(mon, 6) <= lastCompleteDay; mon = addDays(mon, 7)) {
      if (addDays(mon, 3).getFullYear() !== year) continue
      const sun = addDays(mon, 6)
      const total = all.filter(d => d.day >= mon && d.day <= sun).length
      if (total <= limit) weeksWithin++
      if (total === limit) earn('precision', sun)
    }
  }

  // By the clock, not the 6am cutoff: 12:00–12:59am on Jan 1 of this year. (The cutoff files these
  // drinks under Dec 31, so they're checked against every drink, not just this year's.)
  const headStart = all.find(d => d.at.getFullYear() === year && d.at.getMonth() === 0 && d.at.getDate() === 1 && d.at.getHours() === 0 && d.ms <= now.getTime())
  if (headStart) earn('headstart', yearStart)

  if (kingWeeks) {
    const won = kingWeeks.filter(mon => addDays(mon, 3).getFullYear() === year).sort((a, b) => a - b)
    if (won.length) earn('king', addDays(won[0], 6))
    let streak = 0
    won.forEach((mon, i) => {
      streak = i && differenceInCalendarDays(mon, won[i - 1]) === 7 ? streak + 1 : 1
      if (streak >= 3) earn('jonny', addDays(mon, 6))
    })
  }

  const values = {
    alcoholic: yd.length,
    volume: nightList.length,
    dimaggio: bestStreak,
    camel: bestDry,
    shots: yd.filter(d => d.type === 'shot').length,
    rules: weeksWithin,
  }

  // Goal and unit for the progress line on each count-based badge's card.
  const goals = {
    rainbow: [4, 'drink types in a night'], nines: [9, 'beers in a night'], psycho: [5, 'shots in a night'],
    mixologist: [5, 'cocktails in a night'], double: [10, 'drinks in a night'], frat: [20, 'beers in a week'],
    winemom: [10, 'wines in a week'], hattrick: [3, '5+ nights in a week'], mondays: [3, 'drinks on a Monday'],
    early: [3, 'morning drinks'], habit: [50, 'of the same drink in a row'], scaries: [4, 'Sundays in a row'],
    dd2: [2, 'types at 10+ in a week'], dd3: [3, 'types at 10+ in a week'], dd4: [4, 'types at 10+ in a week'],
    ...(limit > 0 && { heathen: [limit + 1, 'drinks in a night'] }),
  }
  const progressOf = id => goals[id] && { value: Math.min(best[id] || 0, goals[id][0]), goal: goals[id][0], unit: goals[id][1] }

  return {
    year,
    tracks: TRACKS.map(t => {
      const level = levelOf(values[t.id], t.levels)
      return { ...t, value: values[t.id], level, caption: level ? t.levels[level - 1][1] : null, next: t.levels[level]?.[0] ?? null }
    }),
    badges: BADGES.map(b => ({ ...b, earned: earned[b.id] || null, unknown: b.needsAccount && !kingWeeks, progress: b.secret ? null : progressOf(b.id) || null })),
  }
}

// Years before the current one that have any drinks, newest first.
// 2026 was the preseason: badges worked, but the friend group only joined in December, so it never
// goes on the trophy shelf. Seasons that count start here.
export const FIRST_SEASON = 2027

export function pastYears(drinks, now = new Date()) {
  const thisYear = effectiveDay(now).getFullYear()
  return [...new Set(drinks.map(d => effectiveDay(d).getFullYear()))].filter(y => y < thisYear && y >= FIRST_SEASON).sort((a, b) => b - a)
}

// What logging one drink unlocks: badges earned and track levels reached that weren't there before.
// Checks the drink's own year and the calendar year of its timestamp (Head Start sits across both).
export function newUnlocks(drinks, drink, { limit, now = new Date() } = {}) {
  const years = [...new Set([effectiveDay(drink).getFullYear(), wallClock(drink).getFullYear()])]
  const after = [...drinks, drink]
  const out = []
  for (const year of years) {
    const a = badgesForYear(drinks, year, { limit, now }), b = badgesForYear(after, year, { limit, now })
    b.badges.forEach((x, i) => { if (x.earned && !a.badges[i].earned && !out.some(o => o.id === x.id)) out.push({ id: x.id, emoji: x.emoji, title: x.name, how: x.how, caption: x.caption }) })
    b.tracks.forEach((t, i) => {
      if (t.level > a.tracks[i].level && !out.some(o => o.id === t.id)) out.push({ id: t.id, emoji: t.emoji, title: `${t.name} lvl ${t.level}`, how: `${t.levels[t.level - 1][0]} ${t.unit}`, caption: t.caption })
    })
  }
  return out
}
