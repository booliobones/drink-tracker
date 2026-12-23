export const DAY_CUTOFF_HOURS = 6

// Drinks carry the clock of the place they were logged, so travel never shifts them. New drinks save
// the phone's offset when logged (tzOffset, in getTimezoneOffset minutes: New York winter = 300,
// India = -330). Older drinks were all logged in New York, so they fall back to New York time.
export const HOME_TIME_ZONE = 'America/New_York'

const homeFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: HOME_TIME_ZONE, hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
})
const homeOffsets = new Map() // the Intl lookup is slow, so remember it per timestamp

function homeOffsetAt(ms) {
  let off = homeOffsets.get(ms)
  if (off === undefined) {
    const p = Object.fromEntries(homeFmt.formatToParts(new Date(ms)).map(x => [x.type, x.value]))
    const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second)
    off = Math.round((ms - asUtc) / 60000)
    homeOffsets.set(ms, off)
  }
  return off
}

export function drinkOffset(d) {
  return Number.isFinite(d.tzOffset) ? d.tzOffset : homeOffsetAt(new Date(d.timestamp).getTime())
}

// A Date whose local fields (getHours, getDate, format...) read the clock where the drink was logged,
// whatever time zone this phone is in now. Use it for clock times and days; use the real timestamp
// for durations and ordering.
export function wallClock(d) {
  const ms = new Date(d.timestamp).getTime()
  const off = drinkOffset(d)
  let t = ms + (new Date(ms).getTimezoneOffset() - off) * 60000
  t = ms + (new Date(t).getTimezoneOffset() - off) * 60000 // settle a daylight-saving change on this phone
  return new Date(t)
}

// The day a drink counts toward: before 6am belongs to the previous night (4am Sunday is Saturday
// night). Pass a drink to use its own clock; pass a time (like now) to use this phone's clock.
export function effectiveDay(x) {
  const base = x && typeof x === 'object' && !(x instanceof Date) ? wallClock(x) : new Date(x)
  const d = new Date(base.getTime() - DAY_CUTOFF_HOURS * 60 * 60 * 1000)
  d.setHours(0, 0, 0, 0)
  return d
}
