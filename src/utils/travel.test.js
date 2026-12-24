import { describe, it, expect } from 'vitest'
import { effectiveDay, wallClock, drinkOffset } from './dayBoundary'
import { badgesForYear } from './badges'

// These run with the phone set to New York, India and London (see "npm test"). Every drink is given
// as a real UTC moment, so the answers must be the same whatever time zone the phone is in.
const IST = -330, EST = 300, EDT = 240
let id = 0
const drink = (iso, tzOffset, type = 'beer') => ({ id: ++id, timestamp: iso, type, description: '', ...(tzOffset !== undefined && { tzOffset }) })
const day = d => effectiveDay(d).toDateString()
const clock = d => { const w = wallClock(d); return `${w.getHours()}:${String(w.getMinutes()).padStart(2, '0')}` }
const earned = (drinks, year, now) => badgesForYear(drinks, year, { limit: 14, now }).badges.filter(b => b.earned).map(b => b.id)

describe(`drinks keep the clock they were logged in (phone in ${Intl.DateTimeFormat().resolvedOptions().timeZone})`, () => {
  it('old drinks with no saved zone read as New York time', () => {
    const d = drink('2026-12-21T01:00:00Z') // 8pm Dec 20 in New York
    expect(drinkOffset(d)).toBe(EST)
    expect(clock(d)).toBe('20:00')
    expect(day(d)).toBe('Sun Dec 20 2026')
  })
  it('old summer drinks use New York daylight time', () => {
    const d = drink('2026-07-04T01:30:00Z') // 9:30pm Jul 3 EDT
    expect(drinkOffset(d)).toBe(EDT)
    expect(clock(d)).toBe('21:30')
    expect(day(d)).toBe('Fri Jul 03 2026')
  })
  it('a saved New York offset matches the fallback', () => {
    expect(day(drink('2026-12-21T01:00:00Z', EST))).toBe(day(drink('2026-12-21T01:00:00Z')))
  })
  it('India drinks use India time, including the 6am cutoff', () => {
    expect(clock(drink('2026-12-28T15:30:00Z', IST))).toBe('21:00') // 9pm Dec 28 in India
    expect(day(drink('2026-12-28T15:30:00Z', IST))).toBe('Mon Dec 28 2026')
    expect(day(drink('2026-12-28T20:30:00Z', IST))).toBe('Mon Dec 28 2026') // 2am Dec 29: still the 28th's night
    expect(day(drink('2026-12-29T00:30:00Z', IST))).toBe('Tue Dec 29 2026') // 6am Dec 29: a new day
  })
  it('handles the night clocks spring forward in New York', () => {
    const d = drink('2026-03-08T07:30:00Z') // 3:30am EDT, just after the jump
    expect(clock(d)).toBe('3:30')
    expect(day(d)).toBe('Sat Mar 07 2026')
  })
  it('handles the night clocks fall back in New York', () => {
    const d = drink('2026-11-01T06:30:00Z') // 1:30am EST, the second 1:30 of the night
    expect(clock(d)).toBe('1:30')
    expect(day(d)).toBe('Sat Oct 31 2026')
  })
})

describe(`badges don't change when you travel (phone in ${Intl.DateTimeFormat().resolvedOptions().timeZone})`, () => {
  const now = new Date('2026-12-30T12:00:00Z')
  it('New York evening drinks are not morning drinks, even viewed from India', () => {
    const evening = ['2026-12-11T01:00:00Z', '2026-12-11T02:00:00Z', '2026-12-11T03:00:00Z'].map(t => drink(t)) // 8, 9, 10pm ET
    expect(earned(evening, 2026, now)).not.toContain('early')
    const afternoon = ['2026-12-11T19:00:00Z', '2026-12-11T20:00:00Z', '2026-12-11T21:00:00Z', '2026-12-11T22:00:00Z'].map(t => drink(t)) // 2–5pm ET
    expect(earned(afternoon, 2026, now)).not.toContain('nakturnal')
  })
  it('India morning drinks earn Early Riser by India time', () => {
    const morning = ['2026-12-28T02:00:00Z', '2026-12-28T03:00:00Z', '2026-12-28T04:00:00Z'].map(t => drink(t, IST)) // 7:30–9:30am IST
    expect(earned(morning, 2026, now)).toContain('early')
  })
  it('Head Start counts midnight in India', () => {
    const nye = drink('2026-12-31T18:45:00Z', IST) // 12:15am Jan 1 in India
    expect(earned([nye], 2027, new Date('2027-01-01T12:00:00Z'))).toContain('headstart')
  })
  it('a streak across the flight stays unbroken', () => {
    const trip = [
      drink('2026-12-23T01:00:00Z'),            // Tue Dec 22, 8pm New York
      drink('2026-12-24T01:00:00Z'),            // Wed Dec 23, 8pm New York
      drink('2026-12-25T15:30:00Z', IST),       // Fri Dec 25, 9pm India (Thu spent flying)
      drink('2026-12-26T15:30:00Z', IST),       // Sat Dec 26, 9pm India
    ]
    expect(trip.map(day)).toEqual(['Tue Dec 22 2026', 'Wed Dec 23 2026', 'Fri Dec 25 2026', 'Sat Dec 26 2026'])
  })
})

describe('Almost there while traveling', () => {
  it('a phone in India sees tonight in India time', () => {
    if (Intl.DateTimeFormat().resolvedOptions().timeZone !== 'Asia/Kolkata') return
    // 11pm–1am India time on Dec 26 (17:30–19:30 UTC), checked at 2am India time.
    const shots = ['2026-12-26T17:30:00Z', '2026-12-26T18:30:00Z', '2026-12-26T19:30:00Z'].map(t => drink(t, IST, 'shot'))
    const b = badgesForYear(shots, 2026, { limit: 14, now: new Date('2026-12-26T20:30:00Z') }).badges.find(x => x.id === 'psycho')
    expect(b.progress.now).toBe(3)
  })
})
