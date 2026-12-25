import { describe, it, expect, beforeEach } from 'vitest'
import { earnedKeys, unseen, markSeen } from './badgeSeen'

// A fake phone storage for these tests.
const store = {}
globalThis.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v) }, removeItem: k => { delete store[k] } }

let id = 0
const mk = (d, type = 'beer') => ({ id: ++id, timestamp: d.toISOString(), type, description: '' })
const at = (m, d, h) => new Date(2026, m - 1, d, h)

describe('the new-badge dot', () => {
  beforeEach(() => { for (const k of Object.keys(store)) delete store[k] })

  it('nothing is new before the first record (an update never floods people)', () => {
    const e = earnedKeys([mk(at(12, 5, 20))], 20, at(12, 23, 12))
    expect(e.keys).toContain('firstpour')
    expect(unseen(e)).toEqual([])
  })
  it('a badge earned after the record shows as new, until marked seen', () => {
    const now = at(12, 23, 12)
    markSeen(earnedKeys([], 20, now))                                    // first load: nothing earned
    const e = earnedKeys([mk(at(12, 5, 20))], 20, now)
    expect(unseen(e)).toContain('firstpour')
    markSeen(e)
    expect(unseen(e)).toEqual([])
  })
  it('a quiet unlock (a light week ending) shows as new with no drink logged', () => {
    const drinks = [mk(at(12, 7, 20)), mk(at(12, 12, 20))]              // first ever: Mon Dec 7; that week has 2 drinks
    markSeen(earnedKeys(drinks, 20, at(12, 12, 22)))                     // seen on Saturday night
    expect(unseen(earnedKeys(drinks, 20, at(12, 14, 9)))).toEqual(expect.arrayContaining(['lightweight', 'halfmeasures']))
  })
  it('level-ups count, keyed by level', () => {
    const drinks = Array.from({ length: 100 }, (_, i) => mk(at(1 + Math.floor(i / 25), 1 + (i % 25), 20)))
    markSeen(earnedKeys(drinks.slice(0, 99), 20, at(12, 23, 12)))
    expect(unseen(earnedKeys(drinks, 20, at(12, 23, 12)))).toContain('alcoholic:1')
  })
  it('a new season starts with nothing seen', () => {
    markSeen({ year: 2026, keys: ['firstpour'] })
    expect(unseen({ year: 2027, keys: ['firstpour'] })).toEqual(['firstpour'])
  })
  it('Board-only badges never trigger the dot', () => {
    const e = earnedKeys([mk(at(12, 5, 20))], 20, at(12, 23, 12))
    expect(e.keys).not.toContain('king')
    expect(e.keys).not.toContain('jonny')
  })
})
