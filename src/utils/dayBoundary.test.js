import { describe, it, expect } from 'vitest'
import { effectiveDay } from './dayBoundary'

const day = ts => effectiveDay(ts).toDateString()

describe('6am day cutoff', () => {
  it('counts drinks before 6am toward the night before', () => {
    expect(day('2026-12-06T01:30')).toBe('Sat Dec 05 2026')
    expect(day('2026-12-06T03:30')).toBe('Sat Dec 05 2026')
    expect(day('2026-12-06T05:59')).toBe('Sat Dec 05 2026')
  })
  it('starts the new day at 6am', () => {
    expect(day('2026-12-06T06:00')).toBe('Sun Dec 06 2026')
    expect(day('2026-12-06T21:00')).toBe('Sun Dec 06 2026')
  })
  it('files 12:30am on Jan 1 under Dec 31', () => {
    expect(day('2027-01-01T00:30')).toBe('Thu Dec 31 2026')
  })
})
