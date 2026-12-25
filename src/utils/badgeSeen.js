import { useEffect, useMemo, useState } from 'react'
import { badgesForYear } from './badges'
import { effectiveDay } from './dayBoundary'

// Which earned badges and levels this phone has already shown, so the Board can mark new ones.
// Badges that unlock without a drink being logged (a light week ending, dry days adding up) never
// pop the banner, so this is how people find out about them.
const KEY = 'sip_badges_seen'
const EVENT = 'sip-badges-seen'

// Everything earned this season: badge ids plus "track:level" for each level reached.
// Board-only badges (King of the Hill, Jonny Cash) are left out: the phone can't always know them.
export function earnedKeys(drinks, limit, now = new Date()) {
  const year = effectiveDay(now).getFullYear()
  const r = badgesForYear(drinks, year, { limit, now })
  return {
    year,
    keys: [
      ...r.badges.filter(b => b.earned && !b.needsAccount).map(b => b.id),
      ...r.tracks.filter(t => t.level).map(t => `${t.id}:${t.level}`),
    ],
  }
}

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) } catch { return null }
}

// Earned but not seen yet. Nothing is new before the first record exists (set on first load, so an
// update never floods people with NEW tags); a new season starts with nothing seen.
export function unseen({ year, keys }) {
  const rec = read()
  if (!rec) return []
  const seen = new Set(rec.year === year ? rec.ids : [])
  return keys.filter(k => !seen.has(k))
}

export function markSeen({ year, keys }) {
  const rec = read()
  const ids = rec && rec.year === year ? [...new Set([...rec.ids, ...keys])] : keys
  localStorage.setItem(KEY, JSON.stringify({ year, ids }))
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENT))
}

// For the dots: true when something earned hasn't been seen. Re-checks whenever anything is marked.
export function useHasNewBadges(drinks, limit) {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const bump = () => setTick(t => t + 1)
    window.addEventListener(EVENT, bump)
    return () => window.removeEventListener(EVENT, bump)
  }, [])
  const earned = useMemo(() => {
    try { return earnedKeys(drinks, limit) } catch { return null } // badges are a bonus; never break the app
  }, [drinks, limit])
  useEffect(() => { if (earned && !read()) markSeen(earned) }, [earned])
  return useMemo(() => !!earned && unseen(earned).length > 0, [earned, tick]) // eslint-disable-line react-hooks/exhaustive-deps
}
