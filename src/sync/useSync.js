import { useState, useEffect, useRef, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { syncDrinks, OwnerMismatchError } from './sync'

const DEBOUNCE_MS = 1500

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

  const syncNow = useCallback(async () => {
    if (!userId) return
    if (running.current) { pending.current = true; return }
    running.current = true
    setStatus(s => ({ ...s, state: 'syncing', error: null }))
    try {
      await syncDrinks(userId, () => drinksRef.current, setDrinks)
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
