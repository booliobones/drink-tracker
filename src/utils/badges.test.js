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
    expect(newUnlocks(night, mk(at(11, 21, 21), 'beer'), { limit: 14, now: NOW })).toEqual([])
  })
  it('reports Head Start for a drink just after midnight on New Year\'s', async () => {
    const { newUnlocks } = await import('./badges')
    const now = new Date(2027, 0, 1, 0, 40)
    expect(newUnlocks([], mk(new Date(2027, 0, 1, 0, 30)), { limit: 14, now }).map(u => u.id)).toContain('headstart')
  })
})
