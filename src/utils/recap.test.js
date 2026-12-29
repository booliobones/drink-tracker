import { describe, it, expect } from 'vitest'
import { recapWeek, recapDue, myWeek, secretsInWeek, groupLists, hofInWeek } from './recap'

let id = 0
const mk = (at, type = 'beer', description = '') => ({ id: ++id, timestamp: new Date(at).toISOString(), type, description })
const at = (m, d, h, min = 0) => new Date(2026, m - 1, d, h, min)
const NOW = at(12, 29, 10) // Tuesday Dec 29, 10am: the recap is about Mon Dec 21 – Sun Dec 27
const W = recapWeek(NOW)

describe('recap timing', () => {
  it('is about last Mon–Sun, by the 6am rule', () => {
    expect([W.start, W.end]).toEqual(['2026-12-21', '2026-12-27'])
    expect(recapWeek(at(12, 28, 5)).start).toBe('2026-12-14')   // Monday 5am is still Sunday night
    expect(recapWeek(at(12, 28, 7)).start).toBe('2026-12-21')
  })
  it('shows once per week, never before someone started logging', () => {
    const old = [mk(at(12, 22, 20))]
    expect(recapDue(old, null, NOW)).toBe(true)
    expect(recapDue(old, '2026-12-21', NOW)).toBe(false)         // already seen this week
    expect(recapDue(old, '2026-12-14', NOW)).toBe(true)          // last week's seen; this one's new
    expect(recapDue([mk(at(12, 28, 20))], null, NOW)).toBe(false) // first drink was this week
    expect(recapDue([], null, NOW)).toBe(false)
  })
})

describe('your week', () => {
  it('total, nights, usual, limit, top type and biggest night', () => {
    const drinks = [
      ...Array.from({ length: 10 }, (_, i) => mk(at(11, 30 + (i % 2), 20, i))),   // week of Nov 30: 10
      ...Array.from({ length: 6 }, (_, i) => mk(at(12, 8, 20, i))),               // Dec 7: 6
      ...Array.from({ length: 8 }, (_, i) => mk(at(12, 15, 20, i))),              // Dec 14: 8
      mk(at(12, 21, 20), 'wine'), mk(at(12, 21, 21), 'wine'),
      ...Array.from({ length: 9 }, (_, i) => mk(at(12, 26, 20, i))),              // Sat: 9 beers
      mk(at(12, 28, 1)),                                                          // Mon 1am = Sunday night
      mk(at(12, 28, 20)),                                                         // this week: not counted
    ]
    const w = myWeek(drinks, W, 10)
    expect(w).toMatchObject({ total: 12, nights: 3, usual: 8, over: true, topType: 'beer', biggest: { label: 'Sat', n: 9 } })
  })
  it('usual only counts weeks since you started; a dry week is 0 drinks', () => {
    expect(myWeek([mk(at(12, 22, 20))], W, 20).usual).toBe(null)
    const w = myWeek([mk(at(12, 15, 20))], W, 20)
    expect(w).toMatchObject({ total: 0, nights: 0, usual: 1, over: false, biggest: null })
  })
})

describe('secret badges', () => {
  it('only secret ones earned that week', () => {
    const fish = mk(at(12, 23, 20), 'beer', 'fish')                               // Doghead: public
    const wine = Array.from({ length: 10 }, (_, i) => mk(at(12, 21 + (i % 5), 20, i), 'wine'))
    expect(secretsInWeek([...wine, fish].filter(d => d !== fish), W, 20, NOW).map(b => b.id)).toEqual(['wineland'])
    expect(secretsInWeek([fish], W, 20, NOW)).toEqual([])
  })
})

describe('group lists', () => {
  const board = [
    { user_id: 'a', display_name: 'Ann', total: '20' }, { user_id: 'b', display_name: 'Bob', total: '5' },
    { user_id: 'c', display_name: 'Cat', total: '0' }, { user_id: 'd', display_name: 'Dan', total: '0' },
    { user_id: 'e', display_name: 'Eve', total: '5' },
  ]
  const extras = ['a', 'b', 'c', 'e'].map(user_id => ({ user_id, active: true }))
  it('degenerates: most first, nobody at 0; abstainers: fewest first, active only', () => {
    const g = groupLists(board, extras)
    expect(g.degenerates.map(r => r.display_name)).toEqual(['Ann', 'Bob', 'Eve'])
    expect(g.abstainers.map(r => r.display_name)).toEqual(['Cat', 'Bob', 'Eve']) // Dan is inactive
  })
})

describe('Hall of Fame line', () => {
  const r = (record, rank, end_date, value = 5) => ({ record, rank, end_date, value, display_name: 'Huo', user_id: 'h' })
  it('records set during the week, top spot only, no weeks won', () => {
    const rows = [r('week', 1, '2026-12-27', 41), r('day', 1, '2026-11-01'), r('jump', 1, '2026-12-27', 27), r('beer', 2, '2026-12-26'), r('crowns', 1, '2026-12-27')]
    expect(hofInWeek(rows, W).map(h => [h.id, h.value])).toEqual([['week', 41], ['jump', '+27']])
  })
})
