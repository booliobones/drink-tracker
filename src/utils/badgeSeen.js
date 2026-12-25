import { useEffect, useState } from 'react'
import { badgesForYear } from './badges'
import { effectiveDay } from './dayBoundary'

// New-badge dot. Badges that unlock without a drink being logged (a light week ending, dry days
// adding up) never pop the banner, so the Board marks them instead.
//
// "New" is decided by time, not by a saved list: a badge or level is new if, with the same drinks,
// it wasn't earned yet at the moment you last opened Badges. So history that arrives later (signing
// in, sync from another phone, an import) carries its own old dates and never shows as new.
const KEY = 'sip_badges_seen' // { since: ms of the last look, shown: [keys the unlock banner already showed] }
const EVENT = 'sip-badges-seen'

// Badge ids plus "track:level" for each level reached. Board-only badges (King of the Hill, Jonny
// Cash) are left out: the phone can't always know them.
function keysAt(drinks, limit, year, at) {
  const t = at.getTime()
  const r = badgesForYear(drinks.filter(d => new Date(d.timestamp).getTime() <= t), year, { limit, now: at })
  return [
    ...r.badges.filter(b => b.earned && !b.needsAccount).map(b => b.id),
    ...r.tracks.filter(t => t.level).map(t => `${t.id}:${t.level}`),
  ]
}

function read() {
  try {
    const rec = JSON.parse(localStorage.getItem(KEY))
    return rec && Number.isFinite(rec.since) ? rec : null // older format: start over
  } catch { return null }
}
function write(rec) {
  localStorage.setItem(KEY, JSON.stringify(rec))
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENT))
}

// Earned now but not as of the last look (and not already shown by the banner). Before the first
// look is recorded, nothing is new. Last season's look counts as nothing, so a new season starts fresh.
export function newKeys(drinks, limit, now = new Date()) {
  const rec = read()
  if (!rec) return []
  const year = effectiveDay(now).getFullYear()
  const before = new Set(keysAt(drinks, limit, year, new Date(rec.since)))
  const shown = new Set(rec.shown || [])
  return keysAt(drinks, limit, year, now).filter(k => !before.has(k) && !shown.has(k))
}

// Opening Badges: everything up to now counts as seen.
export function markSeen(now = new Date()) {
  write({ since: now.getTime(), shown: [] })
}

// The unlock banner showed these, so they don't need a dot too.
export function markShown(keys) {
  const rec = read() || { since: Date.now(), shown: [] }
  write({ ...rec, shown: [...new Set([...(rec.shown || []), ...keys])] })
}

// For the dots: true when something new hasn't been seen. Re-checks whenever anything is marked.
export function useHasNewBadges(drinks, limit) {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const bump = () => setTick(t => t + 1)
    window.addEventListener(EVENT, bump)
    return () => window.removeEventListener(EVENT, bump)
  }, [])
  useEffect(() => { // first load: start counting from now
    try { if (!read()) markSeen() } catch { /* storage unavailable: no dot, app carries on */ }
  }, [])
  // Checked just after the screen is drawn, not during it, so the badge math never delays opening the app.
  const [hasNew, setHasNew] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => {
      try { setHasNew(newKeys(drinks, limit).length > 0) } catch { setHasNew(false) } // badges are a bonus; never break the app
    }, 0)
    return () => clearTimeout(t)
  }, [drinks, limit, tick])
  return hasNew
}
