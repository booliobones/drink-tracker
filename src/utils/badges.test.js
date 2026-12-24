import { describe, it, expect } from 'vitest'
import { badgesForYear, pastYears } from './badges'

let id = 0
const mk = (at, type = 'beer') => ({ id: ++id, timestamp: new Date(at).toISOString(), type, description: '' })
const at = (m, d, h, min = 0) => new Date(2026, m - 1, d, h, min)
const NOW = new Date(2026, 11, 23, 15, 0)
const run = (drinks, opts = {}) => badgesForYear(drinks, opts.year ?? 2026, { limit: 14, now: NOW, ...opts })
const earned = (drinks, opts) => run(drinks, opts).badges.filter(b => b.earned).map(b => b.id)
const badge = (drinks, bid, opts) => run(drinks, opts).badges.find(b => b.id === bid)
const times = (n, f) => Array.from({ length: n }, (_, i) => f(i))

describe('night and week badges', () => {
  it('Taste the Rainbow needs all four types in one night', () => {
    expect(earned(['beer', 'wine', 'cocktail', 'shot'].map((t, i) => mk(at(11, 14, 20, i * 10), t)))).toContain('rainbow')
    expect(earned(['beer', 'wine', 'cocktail'].map((t, i) => mk(at(11, 14, 20, i * 10), t)))).not.toContain('rainbow')
  })
  it('Heathen is strictly past the weekly limit in one night, and needs a limit', () => {
    const night = n => times(n, i => mk(at(11, 14, 18, i * 10)))
    expect(earned(night(15))).toContain('heathen')
    expect(earned(night(14))).not.toContain('heathen')
    expect(earned(night(15), { limit: 0 })).not.toContain('heathen')
  })
  it('Double, Triple and Quadruple-Double count 10+ per type within one Mon–Sun week', () => {
    const week = types => types.flatMap((t, ti) => times(10, i => mk(at(11, 2 + (i % 7), 12 + ti * 2 + Math.floor(i / 7)), t)))
    expect(earned(week(['beer', 'wine']))).toEqual(expect.arrayContaining(['dd2']))
    expect(earned(week(['beer', 'wine']))).not.toContain('dd3')
    expect(earned(week(['beer', 'wine', 'cocktail']))).toEqual(expect.arrayContaining(['dd2', 'dd3']))
    expect(earned(week(['beer', 'wine', 'cocktail', 'shot']))).toEqual(expect.arrayContaining(['dd2', 'dd3', 'dd4']))
    // 10 beers on Sunday and 10 wines on Monday fall in different weeks.
    const split = [...times(10, i => mk(at(11, 8, 12 + i))), ...times(10, i => mk(at(11, 9, 12 + i), 'wine'))]
    expect(earned(split)).not.toContain('dd2')
  })
  it('Early Riser counts 6am to noon only', () => {
    expect(earned([6, 8, 11].map(h => mk(at(11, 15, h, 10), 'wine')))).toContain('early')
    expect(earned([2, 3, 4].map(h => mk(at(11, 15, h, 10), 'wine')))).not.toContain('early')
  })
})

describe('secret badges', () => {
  it('The Huo: 3 shots within an hour', () => {
    expect(earned([0, 30, 55].map(m => mk(at(11, 7, 21, m), 'shot')))).toContain('huo')
    expect(earned([0, 30, 61].map(m => mk(at(11, 7, 21, m), 'shot')))).not.toContain('huo')
  })
  it('Rango Full House: 3 beers and 2 cocktails within an hour', () => {
    const fh = gap => ['beer', 'beer', 'beer', 'cocktail', 'cocktail'].map((t, i) => mk(at(11, 14, 20, i * gap), t))
    expect(earned(fh(14))).toContain('fullhouse')
    expect(earned(fh(16))).not.toContain('fullhouse')
  })
  it('Blackout Billy: 15 in a night with 10+ beers', () => {
    expect(earned(times(15, i => mk(at(11, 14, 12, i * 40), i < 10 ? 'beer' : 'wine')))).toContain('billy')
    expect(earned(times(15, i => mk(at(11, 14, 12, i * 40), i < 9 ? 'beer' : 'wine')))).not.toContain('billy')
  })
  it('Neil Meal: drinks in 10 different hours of one day', () => {
    expect(earned(times(10, i => mk(at(11, 14, 12 + i, 5), 'wine')))).toContain('neil')
    expect(earned(times(9, i => mk(at(11, 14, 12 + i, 5), 'wine')))).not.toContain('neil')
  })
  it('Nak-turnal: 4 drinks between 1 and 6am', () => {
    expect(earned([1, 2, 3, 5].map(h => mk(at(11, 15, h, 10), 'wine')))).toContain('nakturnal')
    expect(earned([1, 2, 3, 6].map(h => mk(at(11, 15, h, 10), 'wine')))).not.toContain('nakturnal')
  })
  it('The Bucket: 15 finished one-drink nights; tonight does not count yet', () => {
    expect(earned(times(15, i => mk(at(10, 2 + i * 2, 20), 'wine')))).toContain('bucket')
    const fourteenPlusTonight = [...times(14, i => mk(at(10, 2 + i * 2, 20), 'wine')), mk(at(12, 23, 13), 'wine')]
    expect(earned(fourteenPlusTonight)).not.toContain('bucket')
  })
  it('Jonny Cash: 3 weeks won in a row', () => {
    const mons = [new Date(2026, 10, 2), new Date(2026, 10, 9), new Date(2026, 10, 16)]
    expect(earned([mk(at(11, 3, 20))], { kingWeeks: mons })).toEqual(expect.arrayContaining(['king', 'jonny']))
    expect(earned([mk(at(11, 3, 20))], { kingWeeks: [mons[0], mons[1], new Date(2026, 10, 30)] })).not.toContain('jonny')
  })
  it('Head Start: 12:00–12:59am on Jan 1, by the clock, counts for the new year', () => {
    const now = new Date(2027, 0, 1, 3, 0)
    expect(earned([mk(new Date(2027, 0, 1, 0, 30))], { year: 2027, now })).toContain('headstart')
    expect(earned([mk(new Date(2027, 0, 1, 1, 5))], { year: 2027, now })).not.toContain('headstart')
    expect(earned([mk(new Date(2026, 11, 31, 23, 50))], { year: 2027, now })).not.toContain('headstart')
  })
})

describe('progress on locked badges', () => {
  it('shows the best so far against the goal', () => {
    const wines = times(7, i => mk(at(11, 2 + (i % 5), 20), 'wine'))
    expect(badge(wines, 'winemom').progress).toEqual({ value: 7, goal: 10, unit: 'wines in a week' })
    expect(badge(wines, 'heathen').progress.goal).toBe(15)
  })
  it('never shows progress for secret badges', () => {
    expect(badge([mk(at(11, 7, 21), 'shot')], 'huo').progress).toBeNull()
  })
})

describe('tracks and seasons', () => {
  it('Alcoholic reaches level 1 at 100 drinks', () => {
    const t = n => run(times(n, i => mk(at(1, 2 + Math.floor(i / 3), 20, (i % 3) * 10)))).tracks.find(x => x.id === 'alcoholic')
    expect(t(99).level).toBe(0)
    expect(t(100).level).toBe(1)
  })
  it('2026 is a preseason and never goes on the trophy shelf', () => {
    const d = [mk(at(3, 1, 20)), mk(new Date(2027, 4, 1, 20)), mk(new Date(2028, 1, 1, 20))]
    expect(pastYears(d, new Date(2027, 5, 1))).toEqual([])
    expect(pastYears(d, new Date(2029, 5, 1))).toEqual([2028, 2027])
  })
})

describe('unlock banner on logging', () => {
  it('reports what the new drink unlocks, and nothing when it unlocks nothing', async () => {
    const { newUnlocks } = await import('./badges')
    const night = ['beer', 'wine', 'cocktail'].map((t, i) => mk(at(11, 20, 20, i * 10), t))
    expect(newUnlocks(night, mk(at(11, 20, 21), 'shot'), { limit: 14, now: NOW }).map(u => u.id)).toContain('rainbow')
    // Another beer the same night: nothing new (a beer on a new night would now earn One and Done).
    expect(newUnlocks(night, mk(at(11, 20, 21), 'beer'), { limit: 14, now: NOW })).toEqual([])
  })
  it('reports Head Start for a drink just after midnight on New Year\'s', async () => {
    const { newUnlocks } = await import('./badges')
    const now = new Date(2027, 0, 1, 0, 40)
    expect(newUnlocks([], mk(new Date(2027, 0, 1, 0, 30)), { limit: 14, now }).map(u => u.id)).toContain('headstart')
  })
})

describe('big-week ladder, Speedrun and Passport Stamp', () => {
  // n drinks spread over Mon Nov 2 – Sun Nov 8, at most 12 a night so no single night badge interferes
  const week = n => times(n, i => mk(at(11, 2 + (i % 7), 12 + Math.floor(i / 7)), ['beer', 'wine', 'cocktail', 'shot'][i % 4]))
  it('each rung unlocks at its count within one Mon–Sun week', () => {
    expect(earned(week(29))).not.toContain('rack')
    expect(earned(week(30))).toContain('rack')
    expect(earned(week(55))).toEqual(expect.arrayContaining(['rack', 'hands40', 'saratoga']))
    expect(earned(week(55))).not.toContain('ruth')
    expect(earned(week(70))).toEqual(expect.arrayContaining(['ruth', 'bonds']))
    expect(badge(week(55), 'ruth').progress).toEqual({ value: 55, goal: 60, unit: 'drinks in a week' })
  })
  it('does not add up drinks across two weeks', () => {
    const twoWeeks = [...times(20, i => mk(at(11, 6 + (i % 3), 18 + Math.floor(i / 3)))), ...times(20, i => mk(at(11, 9 + (i % 3), 18 + Math.floor(i / 3))))]
    expect(earned(twoWeeks)).not.toContain('rack')
  })
  it('Speedrun: past the limit on Monday to Thursday nights only', () => {
    const monThu = n => times(n, i => mk(at(11, 2 + (i % 4), 18, Math.floor(i / 4) * 10)))
    expect(earned(monThu(15))).toContain('speedrun')
    expect(earned(monThu(14))).not.toContain('speedrun')
    expect(earned(monThu(15), { limit: 0 })).not.toContain('speedrun')
    // 3am Friday still counts as Thursday night
    expect(earned([...monThu(14), mk(at(11, 6, 3))])).toContain('speedrun')
    expect(earned([...monThu(14), mk(at(11, 6, 20))])).not.toContain('speedrun')
  })
  it('Passport Stamp: a drink saved with a time zone outside the US', () => {
    const d = (iso, tzOffset) => ({ id: ++id, timestamp: iso, type: 'beer', description: '', ...(tzOffset !== undefined && { tzOffset }) })
    expect(earned([d('2026-11-28T15:30:00Z', -330)])).toContain('passport') // India
    expect(earned([d('2026-11-28T20:00:00Z', 0)])).toContain('passport')    // London
    expect(earned([d('2026-11-29T01:00:00Z', 300)])).not.toContain('passport') // New York
    expect(earned([d('2026-11-29T06:00:00Z', 600)])).not.toContain('passport') // Hawaii
    expect(earned([d('2026-11-29T01:00:00Z')])).not.toContain('passport')      // older drink, no zone saved
  })
})

describe('Crescendo', () => {
  const nights = counts => counts.flatMap((n, day) => times(n, i => mk(at(11, 2 + day, 18, i * 5))))
  it('needs 4 nights in a row, each more than the last, 10+ in total', () => {
    expect(earned(nights([1, 2, 3, 4]))).toContain('crescendo')
    expect(earned(nights([2, 3, 5, 8]))).toContain('crescendo')
    expect(earned(nights([1, 2, 3]))).not.toContain('crescendo')
    expect(earned(nights([2, 3, 3, 5]))).not.toContain('crescendo') // a tie breaks it
    expect(badge(nights([1, 2, 3]), 'crescendo').progress).toEqual({ value: 3, goal: 4, unit: 'rising nights in a row' })
  })
  it('a skipped night breaks the run', () => {
    const gap = [...nights([1, 2]), ...times(3, i => mk(at(11, 5, 18, i * 5))), ...times(4, i => mk(at(11, 6, 18, i * 5)))] // Nov 2, 3, (4 off), 5, 6
    expect(earned(gap)).not.toContain('crescendo')
  })
})

describe('easy badges', () => {
  it('First Pour, Mix It Up and Taco Tuesday', () => {
    expect(earned([mk(at(3, 3, 20))])).toEqual(expect.arrayContaining(['firstpour', 'taco'])) // Tue Mar 3
    expect(earned([mk(at(3, 4, 20))])).not.toContain('taco')
    expect(earned([mk(at(3, 4, 20)), mk(at(3, 4, 21), 'wine')])).toContain('mixitup')
  })
  it('One and Done only counts a finished night', () => {
    expect(earned([mk(at(11, 2, 20))])).toContain('oneanddone')
    expect(earned([mk(at(12, 23, 13))])).not.toContain('oneanddone') // tonight could still turn into two
  })
  it('Day Drinker: 2 drinks noon–5pm on a weekday', () => {
    expect(earned([mk(at(12, 1, 13)), mk(at(12, 1, 16, 30))])).toContain('daydrinker')   // Tuesday
    expect(earned([mk(at(12, 1, 13)), mk(at(12, 1, 17, 30))])).not.toContain('daydrinker')
    expect(earned([mk(at(12, 5, 13)), mk(at(12, 5, 14))])).not.toContain('daydrinker')   // Saturday
  })
  it('Brunch Club: 2 drinks 10am–2pm on a weekend', () => {
    expect(earned([mk(at(12, 6, 10, 30)), mk(at(12, 6, 13))])).toContain('brunch')      // Sunday
    expect(earned([mk(at(12, 4, 10, 30)), mk(at(12, 4, 13))])).not.toContain('brunch')  // Friday
  })
  it('School Night: 4+ on a Sunday–Thursday night', () => {
    expect(earned(times(4, i => mk(at(12, 3, 19 + i))))).toContain('schoolnight')       // Thursday
    expect(earned(times(4, i => mk(at(12, 4, 19 + i))))).not.toContain('schoolnight')   // Friday
    expect(earned(times(3, i => mk(at(12, 3, 19 + i))))).not.toContain('schoolnight')
  })
  it('Six Pack, Dear Diary and Ball Drop', () => {
    expect(earned(times(6, i => mk(at(12, 5, 18 + i))))).toContain('sixpack')
    const noted = n => times(n, i => ({ ...mk(at(10, 1 + i, 20)), description: 'ipa' }))
    expect(earned(noted(10))).toContain('diary')
    expect(earned(noted(9))).not.toContain('diary')
    expect(earned([mk(new Date(2026, 11, 31, 23)), mk(new Date(2026, 11, 30, 20))], { now: new Date(2027, 0, 1, 12) })).toContain('balldrop')
  })
  it('Dry Run: 3 dry days in a row, between drinks or up to yesterday', () => {
    expect(earned([mk(at(11, 2, 20)), mk(at(11, 6, 20))])).toContain('dryrun')                       // 3 dry days between
    expect(earned([mk(at(12, 20, 20)), mk(at(12, 22, 20))], { now: new Date(2026, 11, 23, 15) })).not.toContain('dryrun')
  })
})

describe('second batch of easy and mid badges', () => {
  it('Nightcap after midnight, Last Call after 3am', () => {
    expect(earned([mk(at(12, 5, 0, 30))])).toContain('nightcap')
    expect(earned([mk(at(12, 5, 0, 30))])).not.toContain('lastcall')
    expect(earned([mk(at(12, 5, 3, 15))])).toEqual(expect.arrayContaining(['nightcap', 'lastcall']))
    expect(earned([mk(at(12, 5, 23))])).not.toContain('nightcap')
  })
  it('Happy Hour: 2 drinks 4–7pm', () => {
    expect(earned([mk(at(12, 4, 16, 30)), mk(at(12, 4, 18, 45))])).toContain('happyhour')
    expect(earned([mk(at(12, 4, 16, 30)), mk(at(12, 4, 19, 5))])).not.toContain('happyhour')
  })
  it('Wine Down, Double Tap, Cocktail Hour', () => {
    expect(earned([mk(at(12, 4, 20), 'wine'), mk(at(12, 4, 21), 'wine')])).toContain('winedown')
    expect(earned([mk(at(12, 4, 20), 'shot'), mk(at(12, 4, 21), 'shot')])).toContain('doubletap')
    expect(earned(times(3, i => mk(at(12, 4, 20 + i), 'cocktail')))).toContain('cocktailhour')
    expect(earned(times(2, i => mk(at(12, 4, 20 + i), 'cocktail')))).not.toContain('cocktailhour')
  })
  it('Full Weekend needs Fri, Sat and Sun; Long Weekend adds Thursday', () => {
    const fss = [mk(at(12, 4, 21)), mk(at(12, 5, 21)), mk(at(12, 6, 21))] // Fri Dec 4 – Sun Dec 6
    expect(earned(fss)).toContain('fullweekend')
    expect(earned(fss)).not.toContain('longweekend')
    expect(earned([mk(at(12, 3, 21)), ...fss])).toContain('longweekend')
    expect(earned([mk(at(12, 5, 21)), mk(at(12, 6, 21)), mk(at(12, 7, 21))])).not.toContain('fullweekend') // Sat–Mon
    expect(badge([mk(at(12, 4, 21)), mk(at(12, 5, 21))], 'fullweekend').progress).toMatchObject({ value: 2, goal: 3 })
  })
  it('Two-a-Days: before 5pm and after 10pm the same night', () => {
    expect(earned([mk(at(12, 5, 14)), mk(at(12, 5, 22, 30))])).toContain('twoadays')
    expect(earned([mk(at(12, 5, 14)), mk(at(12, 6, 1))])).toContain('twoadays') // 1am is still the same night
    expect(earned([mk(at(12, 5, 14)), mk(at(12, 5, 21))])).not.toContain('twoadays')
  })
  it('Round Robin: all four types in one week, not across two', () => {
    const types = ['beer', 'wine', 'cocktail', 'shot']
    expect(earned(types.map((t, i) => mk(at(12, 1 + i, 20), t)))).toContain('roundrobin') // Tue–Fri, one week
    expect(earned(types.map((t, i) => mk(at(12, 5 + i, 20), t)))).not.toContain('roundrobin') // Sat–Tue spans two weeks
  })
  it('Tasting Flight: 5 different notes in a night', () => {
    const notes = ['ipa', 'IPA ', 'lager', 'stout', 'pilsner', 'sour']
    expect(earned(notes.slice(0, 5).map((n, i) => ({ ...mk(at(12, 5, 18 + i)), description: n })))).not.toContain('tasting') // ipa twice
    expect(earned(notes.map((n, i) => ({ ...mk(at(12, 5, 17 + i)), description: n })))).toContain('tasting')
  })
  it('Back-to-Back: two weeks in a row over the limit', () => {
    const week = mon => times(15, i => mk(at(11, mon + (i % 5), 18 + Math.floor(i / 5))))
    expect(earned([...week(2), ...week(9)])).toContain('backtoback')      // Nov 2 and Nov 9 weeks
    expect(earned([...week(2), ...week(16)])).not.toContain('backtoback') // a week off in between
    const b = badge([...week(2), ...week(9)], 'backtoback')
    expect(b.earned).toEqual(new Date(2026, 10, 13)) // 3 a night, so the 15th drink lands Friday Nov 13
  })
})

describe('third batch: patterns, volume, notes, travel', () => {
  const note = (d, text) => ({ ...d, description: text })
  const nightsFrom = (m, day, counts) => counts.flatMap((n, i) => times(n, j => mk(at(m, day + i, 18 + j))))
  it('Lunch Break: noon–1pm on a weekday only', () => {
    expect(earned([mk(at(12, 1, 12, 30))])).toContain('lunch')          // Tuesday
    expect(earned([mk(at(12, 5, 12, 30))])).not.toContain('lunch')      // Saturday
    expect(earned([mk(at(12, 1, 13, 5))])).not.toContain('lunch')
  })
  it('Palindrome, Fibonacci, Rinse & Repeat, Metronome', () => {
    expect(earned(nightsFrom(11, 2, [2, 4, 6, 4, 2]))).toContain('palindrome')
    expect(earned(nightsFrom(11, 2, [3, 3, 3, 3, 3]))).not.toContain('palindrome') // flat doesn't count
    expect(earned(nightsFrom(11, 2, [3, 3, 3, 3, 3]))).toContain('rinse')
    expect(earned(nightsFrom(11, 2, [2, 2, 2]))).not.toContain('rinse')            // needs 3+
    expect(earned(nightsFrom(11, 2, [1, 1, 2, 3, 5]))).toContain('fibonacci')
    expect(earned(nightsFrom(11, 2, [1, 1, 1, 1, 1, 1, 1]))).toContain('metronome')
    expect(earned(nightsFrom(11, 2, [1, 1, 1, 1, 1, 1, 2]))).not.toContain('metronome')
    expect(badge(nightsFrom(11, 2, [1, 1, 1, 1]), 'metronome').progress).toMatchObject({ value: 4, goal: 7 })
  })
  it('a gap breaks a pattern, and tonight does not count yet', () => {
    const gap = [...nightsFrom(11, 2, [2, 4, 6]), ...nightsFrom(11, 6, [4, 2])] // Nov 5 skipped
    expect(earned(gap)).not.toContain('palindrome')
    expect(earned(nightsFrom(12, 21, [3, 3, 3]))).not.toContain('rinse') // Dec 23 is tonight
  })
  it('volume: Two-Liter, Daily Value, Bottle Service, Taking the Fifth, Tapped the Keg', () => {
    expect(earned(times(6, i => mk(at(12, 5, 18 + i))))).toContain('twoliter')       // 72 oz
    expect(earned(times(5, i => mk(at(12, 5, 18 + i))))).not.toContain('twoliter')   // 60 oz
    expect(earned(times(10, i => mk(at(12, 5, 14 + i), 'cocktail')))).toContain('dailyvalue')   // 2,000
    expect(earned(times(13, i => mk(at(12, 5, 10 + i))))).not.toContain('dailyvalue')           // 1,950
    expect(earned(times(5, i => mk(at(12, 5, 18 + i), 'wine')))).toContain('bottle')
    expect(earned(times(17, i => mk(at(11, 2 + (i % 5), 17 + Math.floor(i / 5)), i % 2 ? 'shot' : 'cocktail')))).toContain('fifth')
    expect(earned(times(165, i => mk(at(1 + Math.floor(i / 25), 1 + (i % 25), 20))))).toContain('keg')
    expect(earned(times(164, i => mk(at(1 + Math.floor(i / 25), 1 + (i % 25), 20))))).not.toContain('keg')
  })
  it('notes: Novelist, Indoor Voice, Splitting the G', () => {
    expect(earned([note(mk(at(12, 5, 20)), 'x'.repeat(50))])).toContain('novelist')
    expect(earned([note(mk(at(12, 5, 20)), 'x'.repeat(49))])).not.toContain('novelist')
    expect(earned([note(mk(at(12, 5, 20)), 'BEST BAR EVER')])).toContain('indoor')
    expect(earned([note(mk(at(12, 5, 20)), 'IPA')])).not.toContain('indoor')
    expect(earned([note(mk(at(12, 5, 20)), 'Best bar EVER')])).not.toContain('indoor')
    expect(earned([note(mk(at(12, 5, 20)), 'pint of GUINNESS')])).toContain('guinness')
  })
  it('Hair of the Dog: a morning drink after a 10+ night', () => {
    const big = times(10, i => mk(at(12, 4, 17 + i * 0.5)))
    expect(earned([...big, mk(at(12, 5, 10))])).toContain('hairdog')
    expect(earned([...big.slice(1), mk(at(12, 5, 10))])).not.toContain('hairdog') // only 9
    expect(earned([...big, mk(at(12, 5, 13))])).not.toContain('hairdog')          // after noon
  })
  it('Detox: a dry week right after a 30+ week', () => {
    const heavy = times(30, i => mk(at(11, 2 + (i % 6), 15 + Math.floor(i / 6))))  // week of Nov 2
    expect(earned(heavy)).toContain('detox')                                        // Nov 9–15 dry
    expect(earned([...heavy, mk(at(11, 12, 20))])).not.toContain('detox')
  })
  it('Jet Lag: two zones 2+ hours apart in a week, but not daylight saving', () => {
    const z = (d, tz) => ({ ...d, tzOffset: tz })
    expect(earned([z(mk(at(12, 1, 20)), 300), z(mk(new Date('2026-12-03T15:00:00Z')), -330)])).toContain('jetlag')
    expect(earned([z(mk(at(12, 1, 20)), 300), z(mk(at(12, 2, 20)), 240)])).not.toContain('jetlag')
  })
})

describe("New Year's week counts in full", () => {
  const LATER = new Date(2027, 0, 20, 12)
  const y27 = { year: 2027, now: LATER }
  // Week of Mon Dec 28 2026 – Sun Jan 3 2027: 12 drinks before New Year's, 18 after.
  const before = times(12, i => mk(new Date(2026, 11, 28 + (i % 4), 18 + Math.floor(i / 4))))
  const after = times(18, i => mk(new Date(2027, 0, 1 + (i % 3), 16 + Math.floor(i / 3))))
  it("a 30-drink week across New Year's earns That's a Rack in the new season", () => {
    expect(earned([...before, ...after], y27)).toContain('rack')
    expect(badge([...before, ...after], 'rack', y27).earned.getFullYear()).toBe(2027)
    expect(earned(after, y27)).not.toContain('rack') // only 18 without December
  })
  it('December drinks still count for the old season, and do not leak into night badges', () => {
    expect(earned([...before, ...after], { year: 2026, now: LATER })).not.toContain('rack') // 2026 only saw 12
    const decOnly = times(10, i => mk(new Date(2026, 11, 31, 14 + i * 0.5)))
    expect(earned(decOnly, y27)).not.toContain('double') // a Dec 31 night is 2026's
  })
  it('Back-to-Back across New Year: a week over in December, then the next week over', () => {
    const decOver = times(15, i => mk(new Date(2026, 11, 28 + (i % 3), 18 + Math.floor(i / 3))))
    const jan1 = mk(new Date(2027, 0, 1, 20))
    const nextWeek = times(15, i => mk(new Date(2027, 0, 4 + (i % 5), 18 + Math.floor(i / 5))))
    expect(earned([...decOver, jan1, ...nextWeek], y27)).toContain('backtoback')
    expect(earned([...decOver, ...nextWeek], y27)).toContain('backtoback') // the second week is all 2027
  })
  it('the Hair of the Dog morning after a big Dec 31 night counts in the new year', () => {
    const nye = times(10, i => mk(new Date(2026, 11, 31, 15 + i * 0.5)))
    expect(earned([...nye, mk(new Date(2027, 0, 1, 10))], y27)).toContain('hairdog')
  })
})
