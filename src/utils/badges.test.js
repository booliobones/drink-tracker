import { describe, it, expect } from 'vitest'
import { badgesForYear, pastYears, almostThere, isInProgress } from './badges'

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
  it('Alice in Wineland: 10+ drinks in a finished week, no beer that week', () => {
    const week = (n, type = 'wine') => times(n, i => mk(at(11, 16 + (i % 5), 20, i), i % 3 ? type : 'cocktail'))
    expect(badge(week(10), 'wineland').earned).toEqual(new Date(2026, 10, 22))
    expect(earned(week(9))).not.toContain('wineland')
    expect(earned([...week(10), mk(at(11, 22, 20), 'beer')])).not.toContain('wineland') // a late beer spoils it
    expect(earned([...week(10), mk(at(11, 23, 20), 'beer')])).toContain('wineland') // next week's beer is fine
    expect(earned(times(10, i => mk(at(12, 21, 20, i), 'wine')))).not.toContain('wineland') // this week isn't over yet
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
})

describe('progress on locked badges', () => {
  it('shows the best so far against the goal', () => {
    const wines = times(7, i => mk(at(11, 2 + (i % 5), 20), 'wine'))
    expect(badge(wines, 'winemom').progress).toMatchObject({ value: 7, goal: 10, unit: 'wines in a week' })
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
})

describe('big-week ladder, Speedrun and Passport Stamp', () => {
  // n drinks spread over Mon Nov 2 – Sun Nov 8, at most 12 a night so no single night badge interferes
  const week = n => times(n, i => mk(at(11, 2 + (i % 7), 12 + Math.floor(i / 7)), ['beer', 'wine', 'cocktail', 'shot'][i % 4]))
  it('each rung unlocks at its count within one Mon–Sun week', () => {
    expect(earned(week(29))).not.toContain('rack')
    expect(earned(week(30))).toContain('rack')
    expect(earned(week(55))).toEqual(expect.arrayContaining(['rack', 'hands40', 'saratoga']))
    expect(earned(week(89))).toEqual(expect.arrayContaining(['bonds', 'kobe']))
    expect(earned(week(89))).not.toContain('gretzky')
    expect(earned(week(100))).toEqual(expect.arrayContaining(['kobe', 'gretzky', 'wilt']))
    expect(earned(week(99))).not.toContain('wilt')
    expect(earned(week(55))).not.toContain('ruth')
    expect(earned(week(70))).toEqual(expect.arrayContaining(['ruth', 'bonds']))
    expect(badge(week(55), 'ruth').progress).toMatchObject({ value: 55, goal: 60, unit: 'drinks in a week' })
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
    expect(badge(nights([1, 2, 3]), 'crescendo').progress).toMatchObject({ value: 3, goal: 4, unit: 'rising nights in a row' })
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
  it('Rinse & Repeat, Metronome', () => {
    expect(earned(nightsFrom(11, 2, [3, 3, 3, 3, 3]))).toContain('rinse')
    expect(earned(nightsFrom(11, 2, [2, 2, 2]))).not.toContain('rinse')            // needs 3+
    expect(earned(nightsFrom(11, 2, [1, 1, 1, 1, 1, 1, 1]))).toContain('metronome')
    expect(earned(nightsFrom(11, 2, [1, 1, 1, 1, 1, 1, 2]))).not.toContain('metronome')
    expect(badge(nightsFrom(11, 2, [1, 1, 1, 1]), 'metronome').progress).toMatchObject({ value: 4, goal: 7 })
  })
  it('a gap breaks a pattern, and tonight does not count yet', () => {
    const gap = [...nightsFrom(11, 2, [3, 3]), ...nightsFrom(11, 5, [3])] // Nov 4 skipped
    expect(earned(gap)).not.toContain('rinse')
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

describe('live progress for Almost there', () => {
  // NOW is Wednesday Dec 23, 3pm. This week started Monday Dec 21.
  const now = (drinks, id, opts) => badge(drinks, id, opts).progress.now
  it('week badges use this week only; best stays the year high', () => {
    const lastWeek = times(27, i => mk(at(12, 14 + (i % 5), 17 + Math.floor(i / 5))))
    const thisWeek = times(20, i => mk(at(12, 21 + (i % 3), 15 + Math.floor(i / 3))))
    const b = badge([...lastWeek, ...thisWeek], 'rack')
    expect(b.progress.value).toBe(27)
    expect(b.progress.now).toBe(20)
    expect(now(lastWeek, 'rack')).toBe(0)
  })
  it('night badges use tonight only', () => {
    expect(now(times(3, i => mk(at(12, 23, 12 + i), 'shot')), 'psycho')).toBe(3)
    expect(now(times(3, i => mk(at(12, 22, 20 + i), 'shot')), 'psycho')).toBe(0) // last night
  })
  it('streaks count only while still running', () => {
    expect(now([19, 20, 21, 22].map(d => mk(at(12, d, 20))), 'metronome')).toBe(4)
    expect(now([18, 19, 20].map(d => mk(at(12, d, 20))), 'metronome')).toBe(0) // ended Dec 20
    expect(now([mk(at(12, 19, 20))], 'dryrun')).toBe(3)                           // dry Dec 20, 21, 22
  })
  it('Full Weekend is live only while the run is unbroken', () => {
    const sat = { now: new Date(2026, 11, 26, 15) }
    expect(now([mk(at(12, 25, 20))], 'fullweekend', sat)).toBe(1)                     // Fri done, Sat ahead
    expect(now([mk(at(12, 25, 20)), mk(at(12, 26, 13))], 'fullweekend', sat)).toBe(2)
    expect(now([mk(at(12, 26, 13))], 'fullweekend', sat)).toBe(0)                     // skipped Friday
    expect(now([mk(at(12, 22, 20))], 'fullweekend')).toBe(0)                          // a Wednesday
  })
  it('year totals are always live, and past years have no live progress', () => {
    const noted = times(4, i => ({ ...mk(at(3, 1 + i, 20)), description: 'ipa' }))
    expect(now(noted, 'diary')).toBe(4)
    const y25 = { year: 2025, now: NOW }
    expect(badge([mk(new Date(2025, 5, 1, 20), 'shot')], 'psycho', y25).progress.now).toBe(0)
  })
})

describe('Almost there row: outliers', () => {
  // NOW is Wednesday Dec 23, 3pm. This week started Monday Dec 21.
  const oneTime = (drinks, opts) => run(drinks, opts).badges.filter(b => !b.secret)
  const row = (drinks, opts) => almostThere(oneTime(drinks, opts)).map(b => `${b.id} ${b.progress.now}/${b.progress.goal}`)
  const ids = (drinks, opts) => almostThere(oneTime(drinks, opts)).map(b => b.id)
  const nowOf = (drinks, bid, opts) => badge(drinks, bid, opts).progress.now

  it('no drinks this year: the row is empty (and hides)', () => {
    expect(row([])).toEqual([])
    expect(row([mk(new Date(2025, 5, 1, 20))])).toEqual([])
  })
  it('never more than 3, never a secret, never an earned badge, never past 100%', () => {
    const busy = [...times(25, i => mk(at(12, 21 + (i % 3), 14 + Math.floor(i / 3)), ['beer', 'wine', 'shot', 'cocktail'][i % 4]))]
    const list = almostThere(oneTime(busy))
    expect(list.length).toBe(3)
    for (const b of list) {
      expect(b.secret).toBeFalsy()
      expect(b.earned).toBeNull()
      expect(b.progress.now).toBeLessThan(b.progress.goal)
      expect(b.progress.now).toBeGreaterThan(0)
    }
  })
  it('sorted by percent; ties go to the easier badge (list order)', () => {
    const list = almostThere(oneTime([mk(at(12, 23, 14))]))
    const pcts = list.map(b => b.progress.now / b.progress.goal)
    expect([...pcts].sort((a, b) => b - a)).toEqual(pcts)
    const order = run([]).badges.map(b => b.id)
    const tied = list.filter(b => b.progress.now / b.progress.goal === pcts[0]).map(b => order.indexOf(b.id))
    expect([...tied].sort((a, b) => a - b)).toEqual(tied)
  })
  it('ladders show only the next rung, then move up once it is earned', () => {
    const week = n => times(n, i => mk(at(12, 21 + (i % 3), 10 + Math.floor(i / 3))))
    expect(ids(week(27))).toContain('rack')
    expect(ids(week(27))).not.toContain('hands40')
    expect(ids(week(35))).toContain('hands40')   // Rack earned at 30
    expect(ids(week(35))).not.toContain('saratoga')
    expect(row(week(35)).find(r => r.startsWith('hands40'))).toBe('hands40 35/40')
  })
  it('limit badges need a limit; with one, Speedrun is live Mon–Thu', () => {
    const mid = times(12, i => mk(at(12, 21 + (i % 3), 12 + Math.floor(i / 3))))
    for (const id of ['heathen', 'speedrun', 'backtoback']) expect(ids(mid, { limit: 0 })).not.toContain(id)
    expect(nowOf(mid, 'speedrun')).toBe(12)                                        // 12 / 15
    expect(nowOf(mid, 'speedrun', { now: new Date(2026, 11, 26, 15) })).toBe(0)     // Saturday: too late
  })
  it('two badges counting drinks in a night: the smaller goal goes first', () => {
    const tonight = times(4, i => mk(at(12, 23, 11 + i)))
    expect(ids(tonight, { limit: 14 }).includes('heathen')).toBe(false)   // Double Digits (10) comes before Heathen (15)
    const low = oneTime(tonight, { limit: 3 })                             // limit 3: Heathen (4) already earned
    expect(low.find(b => b.id === 'heathen').earned).toBeTruthy()
  })
  it('clock windows drop out once they close', () => {
    const hh = [mk(at(12, 23, 16, 30))]
    expect(nowOf(hh, 'happyhour', { now: at(12, 23, 17) })).toBe(1)
    expect(nowOf(hh, 'happyhour', { now: at(12, 23, 20) })).toBe(0)
    const lunch = [mk(at(12, 23, 13))]
    expect(nowOf(lunch, 'daydrinker', { now: at(12, 23, 15) })).toBe(1)
    expect(nowOf(lunch, 'daydrinker', { now: at(12, 23, 18) })).toBe(0)
    const sat = [mk(at(12, 26, 11))]
    expect(nowOf(sat, 'brunch', { now: at(12, 26, 12) })).toBe(1)
    expect(nowOf(sat, 'brunch', { now: at(12, 26, 15) })).toBe(0)
    const am = [mk(at(12, 23, 9))]
    expect(nowOf(am, 'early', { now: at(12, 23, 10) })).toBe(1)
    expect(nowOf(am, 'early', { now: at(12, 23, 13) })).toBe(0)
  })
  it('the 6am cutoff: at 3am last night is still tonight; at 7am it resets', () => {
    const wed = times(4, i => mk(at(12, 23, 20 + i), 'shot'))
    expect(nowOf(wed, 'psycho', { now: at(12, 24, 3) })).toBe(4)
    expect(nowOf(wed, 'psycho', { now: at(12, 24, 7) })).toBe(0)
  })
  it('weeks reset Monday at 6am, not midnight', () => {
    const lastWeek = times(20, i => mk(at(12, 25 + (i % 3), 14 + Math.floor(i / 3))))  // Fri–Sun Dec 25–27
    const opts = n => ({ now: n, limit: 14 })
    expect(nowOf(lastWeek, 'rack', opts(at(12, 28, 3)))).toBe(20)   // Monday 3am: still Sunday night
    expect(nowOf(lastWeek, 'rack', opts(at(12, 28, 7)))).toBe(0)
  })
  it("New Year's week: live week progress on Jan 2 includes the December days", () => {
    const dec = times(10, i => mk(new Date(2026, 11, 29 + (i % 3), 18 + Math.floor(i / 3))))
    const jan = times(8, i => mk(new Date(2027, 0, 1 + (i % 2), 14 + Math.floor(i / 2))))
    const opts = { year: 2027, now: new Date(2027, 0, 2, 22) }
    expect(nowOf([...dec, ...jan], 'rack', opts)).toBe(18)
  })
  it('streaks: Metronome breaks with 2 tonight; Dry Run breaks with a drink today', () => {
    const singles = [19, 20, 21, 22].map(d => mk(at(12, d, 20)))
    expect(nowOf(singles, 'metronome')).toBe(4)
    expect(nowOf([...singles, mk(at(12, 23, 13))], 'metronome')).toBe(4)               // 1 tonight: still on
    expect(nowOf([...singles, mk(at(12, 23, 13)), mk(at(12, 23, 14))], 'metronome')).toBe(0)
    expect(nowOf([mk(at(12, 19, 20))], 'dryrun')).toBe(3)
    expect(nowOf([mk(at(12, 19, 20)), mk(at(12, 23, 13))], 'dryrun')).toBe(0)
  })
  it('yellow tiles: live and at least halfway, next rung only', () => {
    const week = times(25, i => mk(at(12, 21 + (i % 3), 10 + Math.floor(i / 3))))       // 25 this week
    const list = oneTime(week)
    expect(isInProgress(list.find(b => b.id === 'rack'), list)).toBe(true)      // 25/30
    expect(isInProgress(list.find(b => b.id === 'hands40'), list)).toBe(false)  // 25/40 is past halfway, but not the next rung
    const old = oneTime(times(27, i => mk(at(12, 14 + (i % 5), 10 + Math.floor(i / 5)))))  // last week
    expect(isInProgress(old.find(b => b.id === 'rack'), old)).toBe(false)       // best 27, live 0
  })
})

describe('Almost there thresholds', () => {
  const oneTime = (drinks, opts) => run(drinks, opts).badges.filter(b => !b.secret)
  const ids = drinks => almostThere(oneTime(drinks)).map(b => b.id)
  it('needs at least 25%: one beer shows 1/4 badges, never 1/10-style ones', () => {
    const list = almostThere(oneTime([mk(at(12, 23, 14))]))
    expect(list.length).toBeGreaterThan(0)
    for (const b of list) expect(b.progress.now / b.progress.goal).toBeGreaterThanOrEqual(0.25)
    expect(ids([mk(at(12, 23, 14))])).not.toContain('double') // 1/10
  })
  it('year totals only show at 80%+ (row and yellow tiles)', () => {
    const beers = n => times(n, i => mk(at(1 + Math.floor(i / 28), 1 + (i % 28), 20))) // spread Jan–Jun, nothing live tonight
    expect(ids(beers(120))).not.toContain('keg')   // 120/165 = 73%
    expect(ids(beers(140))).toContain('keg')       // 140/165 = 85%
    const l120 = oneTime(beers(120)), l140 = oneTime(beers(140))
    expect(isInProgress(l120.find(b => b.id === 'keg'), l120)).toBe(false)
    expect(isInProgress(l140.find(b => b.id === 'keg'), l140)).toBe(true)
    const notes = n => times(n, i => ({ ...mk(at(3, 1 + i, 20)), description: 'ipa' }))
    expect(ids(notes(7))).not.toContain('diary')   // 7/10
    expect(ids(notes(8))).toContain('diary')       // 8/10
  })
  it('a regular badge at 60% still shows; it is not held to the 80% bar', () => {
    expect(ids(times(3, i => mk(at(12, 23, 12 + i), 'shot')))).toContain('psycho') // 3/5
  })
})

describe('Hat Trick is only live while it can still happen this week', () => {
  const big = (m, d) => times(5, i => mk(at(m, d, 17 + i)))
  it('Saturday with none yet: 2 nights left, needs 3, so not live', () => {
    expect(badge([mk(at(12, 26, 13))], 'hattrick', { now: at(12, 26, 15) }).progress.now).toBe(0)
  })
  it('Saturday with 1 big night already: Sat + Sun can still make 3', () => {
    expect(badge([...big(12, 22)], 'hattrick', { now: at(12, 26, 15) }).progress.now).toBe(1)
  })
  it('Sunday with 1 big night: only tonight left, needs 2, so not live', () => {
    expect(badge([...big(12, 22)], 'hattrick', { now: at(12, 27, 15) }).progress.now).toBe(0)
  })
  it('Sunday with 2, tonight not big yet: live', () => {
    expect(badge([...big(12, 22), ...big(12, 23)], 'hattrick', { now: at(12, 27, 15) }).progress.now).toBe(2)
  })
  it('Sunday with 2 and tonight already a big night would be earned, so a finished 5+ tonight is not double counted', () => {
    const r = badge([...big(12, 22), ...big(12, 26), ...times(5, i => mk(at(12, 27, 10 + i)))], 'hattrick', { now: at(12, 27, 16) })
    expect(r.earned).toBeTruthy()
  })
})

describe('one rule for yellow tiles and Almost there', () => {
  it('every badge in the row is yellow, and every yellow tile could be in the row', () => {
    const tonight = [mk(at(12, 23, 12), 'wine'), mk(at(12, 23, 13), 'wine')]
    const list = run(tonight).badges.filter(b => !b.secret)
    const yellow = list.filter(b => isInProgress(b, list)).map(b => b.id)
    for (const b of almostThere(list)) expect(yellow).toContain(b.id)
    expect(yellow.length).toBeGreaterThanOrEqual(almostThere(list).length)
    expect(yellow).toContain('bottle') // 2/5 = 40%: yellow now, not just in the row
  })
})

describe('temperance badges', () => {
  // limit 14 in these tests, so half is 7
  const wk = (mon, counts) => counts.flatMap((n, i) => times(n, j => mk(at(11, mon + i, 18 + j))))   // November weeks start Mon 2, 9, 16, 23, 30
  it('Half Measures: a finished week with drinks at half the limit or less', () => {
    expect(earned(wk(2, [3, 2, 2]))).toContain('halfmeasures')       // 7
    expect(earned(wk(2, [3, 3, 2]))).not.toContain('halfmeasures')   // 8
    expect(earned([mk(at(12, 21, 20))], { now: at(12, 23, 15) })).not.toContain('halfmeasures') // this week isn't finished
  })
  it('Lightweight: a finished week with 1 to 3 drinks (no limit needed)', () => {
    expect(earned(wk(2, [1, 2]), { limit: 0 })).toContain('lightweight')
    expect(earned(wk(2, [2, 2]))).not.toContain('lightweight')
  })
  it('Bounce Back: half the limit or less right after a week over it', () => {
    expect(earned([...wk(2, [5, 5, 5]), ...wk(9, [3, 2])])).toContain('bounceback')   // 15 then 5
    expect(earned([...wk(2, [5, 5, 5]), ...wk(9, [4, 4])])).not.toContain('bounceback') // 15 then 8
    expect(earned([...wk(2, [5, 5]), ...wk(9, [3])])).not.toContain('bounceback')      // 10 isn't over
  })
  it('Cruise Control: 4 finished weeks in a row within the limit', () => {
    const four = [2, 9, 16, 23].flatMap(m => wk(m, [2]))
    expect(earned(four)).toContain('cruise')
    const broken = [2, 9, 16].flatMap(m => wk(m, [2])).concat(wk(16, [0, 15]))  // week of Nov 16 goes over
    expect(earned(broken, { now: at(11, 25, 12) })).not.toContain('cruise') // dry weeks after count too, so stop on Nov 25
    expect(earned(broken)).toContain('cruise')                               // ...and by December the run is back to 4
  })
  it('Steady Eddie: 4+ nights in a week, none over 3', () => {
    expect(earned(wk(2, [3, 1, 2, 3]), { limit: 0 })).toContain('steady')
    expect(earned(wk(2, [3, 1, 2, 4]))).not.toContain('steady')
    expect(earned(wk(2, [3, 3, 3]))).not.toContain('steady')
  })
  it('Designated Driver: a dry Friday and Saturday since you started', () => {
    const fri = mk(at(11, 6, 20)), sun = mk(at(11, 8, 20)), nextFri = mk(at(11, 13, 20))
    const by = { now: at(11, 15, 12) }                                                       // only the Nov 6–7 and 13–14 weekends are over
    expect(earned([mk(at(11, 2, 20)), fri, sun, nextFri], by)).not.toContain('designated')   // drank both Fridays
    expect(earned([mk(at(11, 2, 20)), sun, nextFri], by)).toContain('designated')            // Nov 6–7 both dry
    expect(earned([mk(at(12, 22, 20))], { now: at(12, 26, 15) })).not.toContain('designated') // Saturday isn't over
  })
  it('Early Night: a finished Fri or Sat with drinks, last one before 10pm', () => {
    expect(earned([mk(at(12, 4, 19)), mk(at(12, 4, 21, 30))])).toContain('earlynight')
    expect(earned([mk(at(12, 4, 19)), mk(at(12, 4, 22, 5))])).not.toContain('earlynight')
    expect(earned([mk(at(12, 4, 19)), mk(at(12, 5, 0, 30))])).not.toContain('earlynight')   // after midnight is still Friday night
    expect(earned([mk(at(12, 3, 19))])).not.toContain('earlynight')                          // a Thursday
  })
  it('Clean Living counts dry days from the first drink through yesterday', () => {
    const t = run([mk(at(12, 1, 20)), mk(at(12, 5, 20))]).tracks.find(x => x.id === 'clean')
    expect(t.value).toBe(20) // Dec 1–22 is 22 days, 2 with drinks
    expect(run([]).tracks.map(x => x.id)).toEqual(['alcoholic', 'volume', 'dimaggio', 'rules', 'clean', 'camel'])
  })
})

describe('more good-behavior badges', () => {
  const nightsFrom = (m, day, counts) => counts.flatMap((n, i) => times(n, j => mk(at(m, day + i, 18 + j))))
  const wk = (mon, counts) => counts.flatMap((n, i) => times(n, j => mk(at(11, mon + i, 18 + j))))
  it('Decrescendo: 4 nights in a row with drinks, each fewer than the last', () => {
    expect(earned(nightsFrom(11, 2, [5, 3, 2, 1]))).toContain('decrescendo')
    expect(earned(nightsFrom(11, 2, [4, 3, 3, 1]))).not.toContain('decrescendo')                 // a tie
    expect(earned([...nightsFrom(11, 2, [4, 3, 2]), ...nightsFrom(11, 6, [1])])).not.toContain('decrescendo') // a dry night breaks it
    expect(earned(nightsFrom(12, 20, [4, 3, 2, 1]))).not.toContain('decrescendo')                // ends tonight (Dec 23), which isn't over
  })
  it('The Tortoise: 4+ drinks, every one at least an hour after the last', () => {
    expect(earned(times(4, i => mk(at(12, 5, 18 + i))))).toContain('tortoise')                    // hourly
    expect(earned([...times(3, i => mk(at(12, 5, 18 + i))), mk(at(12, 5, 20, 30))])).not.toContain('tortoise')
    expect(earned(times(3, i => mk(at(12, 5, 18 + i))))).not.toContain('tortoise')              // only 3
  })
  it('One-Hit Wonder: exactly 1 drink on a finished Fri or Sat night', () => {
    expect(earned([mk(at(12, 5, 20))])).toContain('onehit')                                      // Saturday
    expect(earned([mk(at(12, 5, 20)), mk(at(12, 5, 21))])).not.toContain('onehit')
    expect(earned([mk(at(12, 3, 20))])).not.toContain('onehit')                                  // Thursday
  })
  it('Weekends Only: a finished week with drinks only Friday to Sunday', () => {
    const before = [mk(at(10, 28, 20))]                                                         // started the week before
    expect(earned([...before, ...wk(2, [0, 0, 0, 0, 2, 3, 1])], { now: at(11, 9, 12) })).toContain('weekendsonly')
    expect(earned([...before, ...wk(2, [0, 0, 0, 1, 2, 3, 1])], { now: at(11, 9, 12) })).not.toContain('weekendsonly') // a Thursday drink
  })
  it('Half-Life: 3 weeks in a row, each half the one before, starting at 8+', () => {
    const w = (mon, n) => times(n, i => mk(at(11, mon + (i % 7), 12 + Math.floor(i / 7))))
    expect(earned([...w(2, 16), ...w(9, 8), ...w(16, 4)])).toContain('halflife')
    const by = { now: at(11, 23, 12) }                                                         // before a dry 4th week could finish a new run
    expect(earned([...w(2, 16), ...w(9, 9), ...w(16, 4)], by)).not.toContain('halflife')        // 9 is more than half of 16
    expect(earned([...w(2, 6), ...w(9, 3), ...w(16, 1)], by)).not.toContain('halflife')         // starts under 8
    expect(earned([...w(2, 16), ...w(9, 9), ...w(16, 4)])).toContain('halflife')                // later: 9 → 4 → 0 is a real one
  })
  it('Off-Season: a full month after you started, already over, with 8 or fewer', () => {
    const oct = n => times(n, i => mk(at(10, 1 + i * 3, 20)))                                  // first drink Oct 1
    const by = { now: at(11, 15, 12) }                                                       // November isn't over yet
    expect(earned(oct(8), by)).toContain('offseason')                                        // October: 8
    expect(earned(oct(9), by)).not.toContain('offseason')                                    // October: 9
    expect(earned([mk(at(10, 15, 20))], by)).not.toContain('offseason')                      // started mid-October, so October is partial
    expect(earned(oct(9))).toContain('offseason')                                            // by Dec 23, an empty November counts
  })
})

describe('Doghead', () => {
  const note = text => [{ ...mk(at(12, 5, 20)), description: text }]
  it('any word with "fish" in it, any case', () => {
    expect(earned(note('fish'))).toContain('doghead')
    expect(earned(note('FISH!'))).toContain('doghead')
    expect(earned(note('beer with fish'))).toContain('doghead')
    expect(earned(note('selfish move'))).toContain('doghead')
    expect(earned(note('Fishbowl'))).toContain('doghead')
    expect(earned(note('ipa'))).not.toContain('doghead')
    expect(run([]).badges.find(b => b.id === 'doghead').secret).toBeFalsy()
  })
})

describe('good-behavior week badges skip a half-empty first week', () => {
  it('starting on a Saturday does not earn Weekends Only or Lightweight for that week', () => {
    const sat = [mk(at(12, 5, 20)), mk(at(12, 6, 20))]          // first ever drinks: Sat Dec 5, Sun Dec 6
    expect(earned(sat, { now: at(12, 8, 12) })).not.toContain('weekendsonly')
    expect(earned(sat, { now: at(12, 8, 12) })).not.toContain('lightweight')
    expect(earned(sat, { now: at(12, 8, 12) })).not.toContain('halfmeasures')
    const next = [...sat, mk(at(12, 12, 20))]                     // the next full week, Sat only
    expect(earned(next, { now: at(12, 15, 12) })).toContain('weekendsonly')
  })
})
