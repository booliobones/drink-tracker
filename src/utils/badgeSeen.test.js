import { describe, it, expect, beforeEach } from 'vitest'
import { newKeys, markSeen, markShown } from './badgeSeen'

// A fake phone storage for these tests.
const store = {}
globalThis.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v) }, removeItem: k => { delete store[k] } }

let id = 0
const mk = (d, type = 'beer') => ({ id: ++id, timestamp: d.toISOString(), type, description: '' })
const at = (m, d, h) => new Date(2026, m - 1, d, h)
const at27 = (m, d, h) => new Date(2027, m - 1, d, h)

describe('the new-badge dot', () => {
  beforeEach(() => { for (const k of Object.keys(store)) delete store[k] })

  it('nothing is new before the first look is recorded', () => {
    expect(newKeys([mk(at(12, 5, 20))], 20, at(12, 23, 12))).toEqual([])
  })
  it('signing in later brings back history: none of it shows as new', () => {
    markSeen(at(12, 23, 12))                              // first load on a phone with no drinks yet
    const history = Array.from({ length: 120 }, (_, i) => mk(at(1 + Math.floor(i / 12), 1 + (i % 12), 20)))
    expect(newKeys(history, 20, at(12, 23, 13))).toEqual([]) // sync arrives an hour later
  })
  it('a drink logged after the last look shows its badges as new, until you look again', () => {
    markSeen(at(12, 23, 12))
    const drinks = [mk(at(12, 23, 20))]
    expect(newKeys(drinks, 20, at(12, 23, 21))).toContain('firstpour')
    markSeen(at(12, 23, 21))
    expect(newKeys(drinks, 20, at(12, 23, 22))).toEqual([])
  })
  it('a quiet unlock (a light week ending) shows as new with no drink logged', () => {
    const drinks = [mk(at(12, 7, 20)), mk(at(12, 12, 20))]              // first ever: Mon Dec 7; that week has 2
    markSeen(at(12, 12, 22))                                            // looked Saturday night
    expect(newKeys(drinks, 20, at(12, 14, 9))).toEqual(expect.arrayContaining(['lightweight', 'halfmeasures']))
  })
  it('level-ups count too, including dry days adding up', () => {
    const drinks = [mk(at(12, 1, 20))]
    markSeen(at(12, 5, 12))                                             // Camel at 3 dry days
    expect(newKeys(drinks, 20, at(12, 10, 12))).toContain('camel:1')    // 8 dry days: Lvl 1
  })
  it('what the unlock banner showed gets no dot', () => {
    markSeen(at(12, 23, 12))
    const drinks = [mk(at(12, 23, 20))]
    markShown(['firstpour'])
    expect(newKeys(drinks, 20, at(12, 23, 21))).not.toContain('firstpour')
  })
  it('a new season: badges earned since Jan 1 are new even if last season was seen', () => {
    markSeen(at(12, 30, 12))
    expect(newKeys([mk(at27(1, 1, 20))], 20, at27(1, 2, 12))).toContain('firstpour')
  })
  it('the old saved format starts over instead of flooding', () => {
    store.sip_badges_seen = JSON.stringify({ year: 2026, ids: [] })
    expect(newKeys([mk(at(12, 5, 20))], 20, at(12, 23, 12))).toEqual([])
  })
})

describe('when the phone refuses to save', () => {
  it('the dot check just finds nothing new instead of throwing', () => {
    const real = globalThis.localStorage
    globalThis.localStorage = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
    expect(newKeys([mk(at(12, 5, 20))], 20, at(12, 23, 12))).toEqual([])
    globalThis.localStorage = real
  })
})
