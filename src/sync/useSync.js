import { useState, useEffect, useRef, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { syncDrinks, OwnerMismatchError } from './sync'
import { isExpired } from '../lib/freshAuth'

const DEBOUNCE_MS = 1500
// "Last opened" for the sober board's active rule. At most one tiny write every few hours.
const SEEN_KEY = 'sip_seen_ping'
const SEEN_EVERY_MS = 6 * 60 * 60 * 1000

// Shares this phone's weekly limit so the Board can flag "over the limit" (only yes/no is ever shown
// to others). Writes only when the limit or account changes; failures just retry next time.
const LIMIT_KEY = 'sip_limit_shared'
export function useShareLimit(userId, limit) {
  useEffect(() => {
    if (!supabase || !userId || !Number.isInteger(limit) || limit < 1 || limit > 1000) return
    const tag = `${userId}:${limit}`
    try { if (localStorage.getItem(LIMIT_KEY) === tag) return } catch { return }
    supabase.rpc('set_weekly_limit', { p_limit: limit }).then(({ error }) => {
      if (!error) try { localStorage.setItem(LIMIT_KEY, tag) } catch { /* optional */ }
    }, () => {})
  }, [userId, limit])
}

export function useSync(drinks, setDrinks) {
  const [session, setSession] = useState(null)
  const [status, setStatus] = useState({ state: 'idle', lastSynced: null, error: null, ownerMismatch: false })
  const drinksRef = useRef(drinks)
  const running = useRef(false)
  const pending = useRef(false)

  useEffect(() => { drinksRef.current = drinks }, [drinks])

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => subscription.unsubscribe()
  }, [])

  const userId = session?.user?.id

  // Tell the server this person is still around: on open and when the app comes back to the front.
  // Fire and forget; a failure (or an older database without it) changes nothing for the user.
  useEffect(() => {
    if (!userId) return
    const ping = () => {
      if (document.visibilityState === 'hidden') return
      try {
        if (Date.now() - Number(localStorage.getItem(SEEN_KEY) || 0) < SEEN_EVERY_MS) return
        localStorage.setItem(SEEN_KEY, String(Date.now()))
      } catch { return }
      supabase.rpc('mark_seen').then(() => {}, () => {})
    }
    ping()
    document.addEventListener('visibilitychange', ping)
    return () => document.removeEventListener('visibilitychange', ping)
  }, [userId])

  const syncNow = useCallback(async () => {
    if (!userId) return
    if (running.current) { pending.current = true; return }
    running.current = true
    setStatus(s => ({ ...s, state: 'syncing', error: null }))
    try {
      try {
        await syncDrinks(userId, () => drinksRef.current, setDrinks)
      } catch (e) {
        // Pass expired while the app was in the background: renew it and sync again (safe to repeat).
        if (!isExpired(e)) throw e
        await supabase.auth.refreshSession()
        await syncDrinks(userId, () => drinksRef.current, setDrinks)
      }
      setStatus({ state: 'idle', lastSynced: new Date(), error: null, ownerMismatch: false })
    } catch (e) {
      setStatus(s => ({ ...s, state: 'error', error: e.message, ownerMismatch: e instanceof OwnerMismatchError }))
    } finally {
      running.current = false
      if (pending.current) { pending.current = false; syncNow() }
    }
  }, [userId, setDrinks])

  useEffect(() => {
    if (!userId) return
    const t = setTimeout(syncNow, DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [drinks, userId, syncNow])

  useEffect(() => {
    window.addEventListener('online', syncNow)
    return () => window.removeEventListener('online', syncNow)
  }, [syncNow])

  return { enabled: !!supabase, session, userId, status, syncNow }
}
