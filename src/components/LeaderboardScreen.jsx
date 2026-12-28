import { useState, useEffect, useMemo } from 'react'
import { startOfWeek, addDays, addWeeks, startOfYear, endOfYear, format, eachWeekOfInterval } from 'date-fns'
import { supabase } from '../lib/supabase'
import { withFreshAuth } from '../lib/freshAuth'
import { effectiveDay } from '../utils/dayBoundary'
import BadgesView, { Popup } from './BadgesView'
import AdminView from './AdminView'
import { DRINK_EMOJI } from '../utils/drinkTypes'
import { useHasNewBadges } from '../utils/badgeSeen'
import { deleteCloudData, readPresyncBackup, forgetDeviceLink } from '../sync/sync'

const card = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '18px 20px' }
const label = { fontSize: 13, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 12 }
const input = { width: '100%', background: 'var(--bg3)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', padding: '12px 14px', color: 'var(--text)', fontSize: 15, outline: 'none', marginBottom: 10 }
const primaryBtn = { width: '100%', padding: '13px', borderRadius: 'var(--radius-sm)', border: 'none', background: 'linear-gradient(135deg, var(--gold), var(--amber))', color: '#111', fontSize: 15, fontWeight: 700, cursor: 'pointer' }
const secondaryBtn = { width: '100%', padding: '12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)', background: 'var(--bg3)', color: 'var(--text2)', fontSize: 14, cursor: 'pointer' }
const dangerBtn = { ...secondaryBtn, border: '1px solid #5a2020', background: 'transparent', color: '#c05050' }
const muted = { fontSize: 12, color: 'var(--text3)', lineHeight: 1.5 }
const errorText = { fontSize: 12, color: 'var(--red)', marginTop: 8 }
const MEDALS = ['🥇', '🥈', '🥉']
const TOP_N = 5
const DEGEN_KEY = 'sip_degenerate'

// Tap a player on the Week board: how their day is going. Counts only, never times or notes.
// The Board's icons are explained here instead of in a legend, so the list itself stays clean.
export function PlayerCard({ row, isMe, tonight, failed, ex, degen, onClose }) {
  const mine = tonight?.filter(t => t.user_id === row.user_id) ?? []
  const total = mine.reduce((s, t) => s + t.n, 0)
  const byType = Object.keys(DRINK_EMOJI).map(type => [type, mine.find(t => t.type === type)?.n ?? 0]).filter(([, n]) => n > 0)
  const notes = [
    degen && ex?.streak >= 2 && ['🔥', `${ex.streak} days in a row`],
    degen && ex?.last_week_champ && ['👑', 'Won last week'],
    !degen && ex?.active !== false && ex?.dry_days >= 2 && ['🌿', `${ex.dry_days} days dry`],
    ex?.over_limit && ['🔴', `Over ${isMe ? 'your' : 'their'} limit this week`, true],
  ].filter(Boolean)
  return (
    <Popup onClose={onClose} gold={total > 0}>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, color: 'var(--text)' }}>
        {row.display_name}{isMe && <span style={{ fontSize: 12, color: 'var(--text3)', fontFamily: 'var(--font-body)', fontWeight: 400 }}> (you)</span>}
      </div>
      <div style={{ ...label, marginTop: 14, marginBottom: 8 }}>Today</div>
      {!tonight ? (
        <div style={muted}>{failed ? "Couldn't load today right now." : 'Loading…'}</div>
      ) : total === 0 ? (
        <div style={{ fontSize: 15, color: 'var(--text2)' }}>Dry so far today.</div>
      ) : (
        <>
          <div>
            <span style={{ fontFamily: 'var(--font-display)', fontSize: 40, fontWeight: 900, color: 'var(--gold)', lineHeight: 1 }}>{total}</span>
            <span style={{ fontSize: 13, color: 'var(--text3)', marginLeft: 6 }}>{total === 1 ? 'drink' : 'drinks'}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 14, marginTop: 10, fontSize: 16, color: 'var(--text2)' }}>
            {byType.map(([type, n]) => <span key={type}>{DRINK_EMOJI[type]} {n}</span>)}
          </div>
        </>
      )}
      {notes.length > 0 && (
        <div style={{ borderTop: '1px solid var(--border)', marginTop: 16, paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {notes.map(([icon, text, red]) => (
            <div key={text} style={{ fontSize: 13, color: red ? 'var(--red)' : 'var(--text2)' }}>{icon} {text}</div>
          ))}
        </div>
      )}
    </Popup>
  )
}

// Last results from the server, kept on the device so the Board shows instantly on the next visit
// while fresh numbers load in the background. Purely a display cache: drinks never come from here.
const boardCache = (() => {
  const KEY = 'sip_board_cache'
  const MAX_ENTRIES = 40
  let mem = {}
  try { mem = JSON.parse(localStorage.getItem(KEY) || '{}') } catch { mem = {} }
  return {
    get: k => mem[k],
    // Keeps only the most recently saved entries: keys carry dates, so without a cap old days pile up forever.
    set: (k, v) => {
      delete mem[k]; mem[k] = v
      const keys = Object.keys(mem)
      keys.slice(0, Math.max(0, keys.length - MAX_ENTRIES)).forEach(old => delete mem[old])
      try { localStorage.setItem(KEY, JSON.stringify(mem)) } catch { /* storage full: cache is optional */ }
    },
  }
})()

function pill(active) {
  return {
    fontSize: 11, padding: '4px 10px', borderRadius: 999, cursor: 'pointer',
    border: '1px solid', borderColor: active ? 'var(--gold)' : 'var(--border)',
    background: active ? 'var(--gold)' : 'transparent', color: active ? '#111' : 'var(--text3)',
  }
}

// weekOffset: 0 = this week, -1 = last week, and so on.
function periodRange(period, weekOffset = 0) {
  const today = effectiveDay(new Date())
  if (period === 'week') {
    const start = addWeeks(startOfWeek(today, { weekStartsOn: 1 }), weekOffset)
    return { start, end: addDays(start, 6), title: `Week of ${format(start, 'MMM d')}` }
  }
  if (period === 'hof') return { start: today, end: today, title: 'Hall of Fame' }
  return { start: startOfYear(today), end: endOfYear(today), title: format(today, 'yyyy') }
}

// Ordered by how coveted they are: volume first, then by drink type, then streaks.
const HOF_RECORDS = [
  { id: 'week', emoji: '📆', title: 'Most drinks in a week', unit: 'drinks' },
  { id: 'day', emoji: '🍻', title: 'Most drinks in a night', unit: 'drinks' },
  { id: 'month', emoji: '🗓️', title: 'Most drinks in a month', unit: 'drinks' },
  { id: 'crowns', emoji: '👑', title: 'Most weeks won', unit: 'weeks' },
  { id: 'jump', emoji: '📈', title: 'Biggest week-to-week jump', unit: 'more drinks' },
  { id: 'beer', emoji: '🍺', title: 'Most beers in a night', unit: 'beers' },
  { id: 'wine', emoji: '🍷', title: 'Most wine in a night', unit: 'glasses' },
  { id: 'cocktail', emoji: '🍸', title: 'Most cocktails in a night', unit: 'cocktails' },
  { id: 'shots', emoji: '🥃', title: 'Most shots in a night', unit: 'shots' },
  { id: 'drink_streak', emoji: '🔥', title: 'Longest drinking streak', unit: 'days' },
  { id: 'dry_streak', emoji: '🌿', title: 'Longest dry streak', unit: 'days' },
]

// Supabase returns dates as 'yyyy-MM-dd'; parse as local dates so they don't shift a day.
const parseDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
function recordDates(r) {
  const s = parseDay(r.start_date), e = parseDay(r.end_date)
  if (r.record === 'month') return format(s, 'MMMM yyyy')
  if (r.record === 'crowns') return `Latest: week of ${format(addDays(e, -6), 'MMM d, yyyy')}`
  if (r.record === 'jump') return `Week of ${format(s, 'MMM d, yyyy')} · ${r.extra} → ${r.extra + r.value}`
  if (r.start_date === r.end_date) return format(s, 'MMM d, yyyy')
  if (r.record === 'week') return `Week of ${format(s, 'MMM d, yyyy')}`
  return s.getFullYear() === e.getFullYear()
    ? `${format(s, 'MMM d')} – ${format(e, 'MMM d, yyyy')}`
    : `${format(s, 'MMM d, yyyy')} – ${format(e, 'MMM d, yyyy')}`
}

const hofValue = r => r.record === 'jump' ? `+${r.value}` : r.value

function HallOfFame({ userId, lastSynced }) {
  const [rows, setRows] = useState(() => boardCache.get('hof2') ?? null)
  const [error, setError] = useState(null)
  const [open, setOpen] = useState(null)

  useEffect(() => {
    let cancelled = false
    const today = format(effectiveDay(new Date()), 'yyyy-MM-dd')
    withFreshAuth(() => supabase.rpc('get_hall_of_fame_v2', { p_today: today })).then(({ data, error }) => {
      if (cancelled) return
      if (error) setError(error.message)
      else { setError(null); setRows(data); boardCache.set('hof2', data) }
    })
    return () => { cancelled = true }
  }, [lastSynced])

  if (error) return <div style={errorText}>{error}</div>
  if (!rows) return <div style={muted}>Loading…</div>
  return (
    <>
      {HOF_RECORDS.map(rec => {
        const places = rows.filter(x => x.record === rec.id).sort((a, b) => a.rank - b.rank)
        const r = places[0]
        const isMe = r?.user_id === userId
        const isOpen = open === rec.id
        const canOpen = places.length > 1
        return (
          <div key={rec.id} onClick={canOpen ? () => setOpen(isOpen ? null : rec.id) : undefined} style={{
            padding: '10px 12px', marginBottom: 6, cursor: canOpen ? 'pointer' : 'default',
            borderRadius: 'var(--radius-sm)', background: isMe ? 'var(--bg3)' : 'transparent',
            border: '1px solid', borderColor: isMe ? 'var(--gold)' : 'var(--border)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ width: 28, textAlign: 'center', fontSize: 20 }}>{rec.emoji}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12, color: 'var(--text3)' }}>{rec.title}</div>
                <div style={{ fontSize: 15, color: 'var(--text)' }}>
                  {r ? r.display_name : '—'}{isMe && <span style={{ fontSize: 11, color: 'var(--text3)' }}> (you)</span>}
                </div>
                {r && <div style={{ fontSize: 11, color: 'var(--text3)' }}>{recordDates(r)}</div>}
              </div>
              {r && (
                <div style={{ textAlign: 'right', minWidth: 64 }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 900, color: 'var(--gold)', lineHeight: 1 }}>{hofValue(r)}</div>
                  <div style={{ fontSize: 10, color: 'var(--text3)' }}>{rec.unit}</div>
                </div>
              )}
              <span style={{ fontSize: 10, color: 'var(--text3)', width: 10 }}>{canOpen ? (isOpen ? '▴' : '▾') : ''}</span>
            </div>
            {isOpen && places.slice(1).map(p => (
              <div key={p.rank} style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
                <span style={{ width: 28, textAlign: 'center', fontSize: 16 }}>{p.rank === 2 ? '🥈' : '🥉'}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, color: 'var(--text)' }}>
                    {p.display_name}{p.user_id === userId && <span style={{ fontSize: 11, color: 'var(--text3)' }}> (you)</span>}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text3)' }}>{recordDates(p)}</div>
                </div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 900, color: 'var(--text2)', minWidth: 64, textAlign: 'right' }}>{hofValue(p)}</div>
                <span style={{ width: 10 }} />
              </div>
            ))}
          </div>
        )
      })}
      <div style={{ ...muted, fontSize: 11, marginTop: 4 }}>All-time · tap a record for 2nd and 3rd · ties go to whoever set it first</div>
    </>
  )
}

function SignIn() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState('signin')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const isSignUp = mode === 'signup'
  const ready = email.trim() && password.length >= 6

  const submit = async () => {
    setBusy(true); setError(null)
    const creds = { email: email.trim(), password }
    const { data, error } = isSignUp
      ? await supabase.auth.signUp(creds)
      : await supabase.auth.signInWithPassword(creds)
    setBusy(false)
    if (error) setError(error.message)
    else if (isSignUp && !data.session) setError('Account created, but email confirmation is still turned on in Supabase, so it can’t sign in yet.')
  }

  return (
    <div style={card}>
      <div style={label}>🏆 Leaderboard</div>
      <p style={{ ...muted, marginBottom: 16 }}>
        Sign in to back up your drinks and compare weekly and yearly totals with friends. Your drinks stay on this device too — signing in is optional.
      </p>
      <input type="email" autoComplete="username" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} style={input} />
      <input type="password" autoComplete={isSignUp ? 'new-password' : 'current-password'} placeholder={isSignUp ? 'Choose a password (6+ characters)' : 'Password'} value={password} onChange={e => setPassword(e.target.value)} onKeyDown={e => e.key === 'Enter' && ready && submit()} style={input} />
      <button onClick={submit} disabled={busy || !ready} style={{ ...primaryBtn, opacity: busy || !ready ? 0.6 : 1, marginBottom: 10 }}>
        {busy ? 'One sec…' : isSignUp ? 'Create account' : 'Sign in'}
      </button>
      <button onClick={() => { setMode(isSignUp ? 'signin' : 'signup'); setError(null) }} style={secondaryBtn}>
        {isSignUp ? 'Have an account? Sign in' : 'New here? Create an account'}
      </button>
      {error && <div style={errorText}>{error}</div>}
    </div>
  )
}

function ChangePassword() {
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState(null)

  const save = async () => {
    const { error } = await supabase.auth.updateUser({ password })
    setMsg(error ? error.message : 'Password updated')
    if (!error) { setPassword(''); setOpen(false) }
  }

  if (!open) return (
    <>
      <button onClick={() => { setOpen(true); setMsg(null) }} style={secondaryBtn}>Change password</button>
      {msg && <div style={muted}>{msg}</div>}
    </>
  )
  return (
    <div>
      <input type="password" autoComplete="new-password" placeholder="New password (6+ characters)" value={password} onChange={e => setPassword(e.target.value)} style={input} />
      <button onClick={save} disabled={password.length < 6} style={{ ...secondaryBtn, opacity: password.length < 6 ? 0.6 : 1 }}>Save password</button>
      {msg && <div style={errorText}>{msg}</div>}
    </div>
  )
}

function DisplayNameForm({ userId, onSaved }) {
  const [name, setName] = useState('')
  const [error, setError] = useState(null)

  const save = async () => {
    setError(null)
    const { error } = await supabase.from('profiles').insert({ id: userId, display_name: name.trim() })
    if (error) setError(error.message)
    else onSaved()
  }

  return (
    <div style={card}>
      <div style={label}>Pick a display name</div>
      <p style={{ ...muted, marginBottom: 12 }}>This is what friends see on the leaderboard. Your email is never shown.</p>
      <input maxLength={30} placeholder="Display name" value={name} onChange={e => setName(e.target.value)} style={input} />
      <button onClick={save} disabled={!name.trim()} style={{ ...primaryBtn, opacity: name.trim() ? 1 : 0.6 }}>Save</button>
      {error && <div style={errorText}>{error}</div>}
    </div>
  )
}

function Board({ userId, lastSynced, drinks, limit }) {
  const [period, setPeriod] = useState('week')
  const hasNewBadges = useHasNewBadges(drinks, limit)
  const [metric, setMetric] = useState('drinks')
  // Degenerate mode (default): most drinks wins. Off: fewest wins, and the icons reward dry spells.
  const [degen, setDegen] = useState(() => localStorage.getItem(DEGEN_KEY) !== 'off')
  const toggleDegen = () => setDegen(on => { try { localStorage.setItem(DEGEN_KEY, on ? 'off' : 'on') } catch { /* optional */ } return !on })
  const [expanded, setExpanded] = useState(false)
  const [fetched, setFetched] = useState({})
  const [error, setError] = useState(null)
  // Past weeks: step back with the arrows, as far as the first week of this year. They show totals
  // and medals only; streaks, days dry, over-limit and the Today card describe right now.
  const [weekOffset, setWeekOffset] = useState(0)
  const { start, end, title } = periodRange(period, weekOffset)
  const live = period === 'week' && weekOffset === 0
  const canGoBack = period === 'week' && start > startOfWeek(startOfYear(effectiveDay(new Date())), { weekStartsOn: 1 })
  const todayKey = format(effectiveDay(new Date()), 'yyyy-MM-dd')
  const isHof = period === 'hof'
  const isBadges = period === 'badges'
  const showWeeksWon = period === 'year' && metric === 'weeks'
  // Weeks won only counts finished weeks, so the range stops at last Sunday.
  const lastSunday = addDays(startOfWeek(effectiveDay(new Date()), { weekStartsOn: 1 }), -1)
  const completedWeeks = lastSunday < start ? 0 : eachWeekOfInterval({ start, end: lastSunday }, { weekStartsOn: 1 }).length
  const startKey = format(start, 'yyyy-MM-dd')
  const endKey = format(showWeeksWon ? lastSunday : end, 'yyyy-MM-dd')
  const lastSundayKey = format(lastSunday, 'yyyy-MM-dd')
  const rowsKey = `${showWeeksWon ? (degen ? 'won' : 'sober') : 'board'}:${startKey}:${endKey}`
  const extrasKey = `extras2:${todayKey}`
  const kingKey = `king:${userId}:${lastSundayKey}`
  const tonightKey = `tonight:${todayKey}`
  const [picked, setPicked] = useState(null)
  const [tonightFailed, setTonightFailed] = useState(false)
  // Fresh results if we have them this visit, otherwise the last ones saved on the device.
  const cached = k => fetched[k] ?? boardCache.get(k) ?? null
  const store = (k, v) => { boardCache.set(k, v); setFetched(f => ({ ...f, [k]: v })) }
  const rows = cached(rowsKey)
  const extras = cached(extrasKey) ?? {}
  const kingRaw = cached(kingKey)
  // Memoized so the badge math only reruns when the wins actually change.
  const kingWeeks = useMemo(() => kingRaw?.map(w => { const [y, m, d] = w.split('-').map(Number); return new Date(y, m - 1, d) }) ?? null, [kingRaw])

  useEffect(() => {
    if (isHof || isBadges) return
    let cancelled = false
    const query = withFreshAuth(() => showWeeksWon
      ? supabase.rpc(degen ? 'get_weeks_won' : 'get_sober_weeks', { p_start: startKey, p_end: endKey })
      : supabase.rpc('get_leaderboard', { p_start: startKey, p_end: endKey }))
    query.then(({ data, error }) => {
      if (cancelled) return
      if (error) setError(error.message)
      else { setError(null); store(rowsKey, showWeeksWon ? data.map(r => ({ ...r, total: r.weeks_won ?? r.weeks })) : data) }
    })
    return () => { cancelled = true }
  }, [isHof, isBadges, showWeeksWon, degen, startKey, endKey, rowsKey, lastSynced])

  // King of the Hill badge: finished weeks this person won. Optional, like the other extras.
  useEffect(() => {
    if (!isBadges) return
    let cancelled = false
    withFreshAuth(() => supabase.rpc('get_my_weeks_won', { p_end: lastSundayKey })).then(({ data, error }) => {
      if (cancelled || error) return
      store(kingKey, data.map(r => r.week))
    })
    return () => { cancelled = true }
  }, [isBadges, lastSundayKey, kingKey, lastSynced])

  // Board extras: streaks, dry days, last week's champ, and who's active (for the sober board).
  // Optional: if this fails, the board just shows without them. Falls back to the older function
  // in case the database hasn't been updated yet.
  useEffect(() => {
    if (period !== 'week' && period !== 'year') return
    let cancelled = false
    withFreshAuth(() => supabase.rpc('get_board_extras_v2', { p_today: todayKey }))
      .then(res => res.error ? withFreshAuth(() => supabase.rpc('get_board_extras', { p_today: todayKey })) : res)
      .then(({ data, error }) => {
        if (cancelled || error) return
        store(extrasKey, Object.fromEntries(data.map(r => [r.user_id, r])))
      })
    return () => { cancelled = true }
  }, [period, todayKey, extrasKey, lastSynced])

  // Ranking. Degenerate mode keeps the server's order (most first). Sober mode puts active people
  // first, fewest drinks on top; inactive people sit at the bottom unranked. Sober weeks (weeks with
  // 0 drinks) are "more is better", so they rank like degenerate mode.
  const lowerWins = !degen && !showWeeksWon
  const isActive = r => extras[r.user_id]?.active ?? true
  const ranked = !rows ? null : lowerWins
    ? [...rows].sort((a, b) => (isActive(b) - isActive(a)) || (a.total - b.total) || a.display_name.localeCompare(b.display_name))
        .map((r, _, all) => ({ ...r, rank: isActive(r) ? 1 + all.filter(o => isActive(o) && o.total < r.total).length : null }))
    : [...rows].sort((a, b) => (b.total - a.total) || a.display_name.localeCompare(b.display_name))
        // On the trophy views a 0 isn't a placing: no rank, no medal.
        .map(r => ({ ...r, rank: showWeeksWon && r.total === 0 ? null : 1 + rows.filter(o => o.total > r.total).length }))
  // Top 5 by default, but a tie at 5th place stays together. On the trophy views (weeks won, sober
  // weeks) anyone at 0 folds away too. Your own row always shows, even if you're further down.
  const fifth = ranked?.[TOP_N - 1]
  const keep = (r, i) => r.user_id === userId || (
    (!showWeeksWon || r.total > 0) && (i < TOP_N || (fifth?.rank != null && r.rank === fifth.rank))
  )
  const shown = !ranked ? null : expanded ? ranked : ranked.filter(keep)
  const hiddenCount = ranked ? ranked.length - shown.length : 0

  // Tonight's counts for every player, loaded with the Week board so a tapped card opens instantly.
  useEffect(() => {
    if (period !== 'week') return
    let cancelled = false
    withFreshAuth(() => supabase.rpc('get_board_tonight', { p_today: todayKey })).then(({ data, error }) => {
      if (cancelled) return
      setTonightFailed(!!error)
      if (!error) store(tonightKey, data)
    })
    return () => { cancelled = true }
  }, [period, todayKey, tonightKey, lastSynced])

  return (
    <div style={card}>
      <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
        {[['week', 'Week'], ['year', 'Year'], ['badges', 'Badges'], ['hof', 'HOF']].map(([p, text]) => (
          <button key={p} onClick={() => { setPeriod(p); setExpanded(false); setWeekOffset(0) }} style={{ ...pill(period === p), flex: 1, position: 'relative' }}>
            {text}{p === 'badges' && hasNewBadges && period !== 'badges' && <span aria-label="new badge" style={{ position: 'absolute', top: 4, right: 6, width: 7, height: 7, borderRadius: 99, background: 'var(--gold)', boxShadow: '0 0 0 2px var(--bg2)' }} />}
          </button>
        ))}
      </div>
      {(period === 'week' || period === 'year') ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12 }}>
          {period === 'week' ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <button onClick={() => { setWeekOffset(o => o - 1); setExpanded(false) }} disabled={!canGoBack} aria-label="Previous week" style={{ all: 'unset', cursor: 'pointer', padding: '0 6px', fontSize: 16, lineHeight: 1, color: canGoBack ? 'var(--text2)' : 'var(--border)' }}>‹</button>
              <button onClick={() => { setWeekOffset(0); setExpanded(false) }} disabled={live} title={live ? undefined : 'Back to this week'} style={{ all: 'unset', cursor: live ? 'default' : 'pointer', ...label, marginBottom: 0, color: live ? 'var(--text3)' : 'var(--gold)' }}>{title}</button>
              <button onClick={() => { setWeekOffset(o => Math.min(0, o + 1)); setExpanded(false) }} disabled={live} aria-label="Next week" style={{ all: 'unset', cursor: 'pointer', padding: '0 6px', fontSize: 16, lineHeight: 1, color: live ? 'var(--border)' : 'var(--text2)' }}>›</button>
            </div>
          ) : <div style={{ ...label, marginBottom: 0 }}>{title}</div>}
          <button onClick={toggleDegen} role="switch" aria-checked={degen} aria-label="Degenerate mode" style={{ all: 'unset', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, color: degen ? 'var(--gold)' : 'var(--text3)' }}>
            {degen ? '😈' : '😇'} Degenerate
            <span style={{ width: 30, height: 17, borderRadius: 99, background: degen ? 'var(--gold)' : 'var(--bg3)', border: '1px solid var(--border)', position: 'relative', transition: 'background .15s' }}>
              <span style={{ position: 'absolute', top: 1, left: degen ? 14 : 1, width: 13, height: 13, borderRadius: 99, background: degen ? '#111' : 'var(--text3)', transition: 'left .15s' }} />
            </span>
          </button>
        </div>
      ) : !isBadges && <div style={label}>{title}</div>}
      {period === 'year' && (
        <div style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', gap: 6 }}>
            {[['drinks', 'Total drinks'], ['weeks', degen ? 'Weeks won' : 'Sober weeks']].map(([m, text]) => (
              <button key={m} onClick={() => { setMetric(m); setExpanded(false) }} style={pill(metric === m)}>{text}</button>
            ))}
          </div>
          {showWeeksWon && <div style={{ ...muted, fontSize: 11, marginTop: 8 }}>{degen ? `Most drinks in a week · ${completedWeeks} weeks so far · ties all win` : `Weeks with 0 drinks · ${completedWeeks} weeks so far`}</div>}
        </div>
      )}
      {isHof && <HallOfFame userId={userId} lastSynced={lastSynced} />}
      {isBadges && <BadgesView drinks={drinks} limit={limit} kingWeeks={kingWeeks} />}
      {!isHof && !isBadges && error && <div style={errorText}>{error}</div>}
      {!isHof && !isBadges && !rows && !error && <div style={muted}>Loading…</div>}
      {!isHof && !isBadges && shown && shown.map(r => {
        const { rank } = r
        const isMe = r.user_id === userId
        const ex = extras[r.user_id]
        return (
          <div key={r.user_id} {...(live && { role: 'button', onClick: () => setPicked(r) })} style={{
            display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', marginBottom: 6, cursor: live ? 'pointer' : 'default',
            borderRadius: 'var(--radius-sm)', background: isMe ? 'var(--bg3)' : 'transparent',
            border: '1px solid', borderColor: isMe ? 'var(--gold)' : 'var(--border)',
          }}>
            <span style={{ width: 28, textAlign: 'center', fontSize: rank && rank <= 3 ? 18 : 13, color: 'var(--text3)' }}>{rank ? MEDALS[rank - 1] || rank : '–'}</span>
            <span style={{ flex: 1, fontSize: 15, color: rank ? 'var(--text)' : 'var(--text3)' }}>
              {r.display_name}{isMe && <span style={{ fontSize: 11, color: 'var(--text3)' }}> (you)</span>}
              {!rank && lowerWins && <span style={{ fontSize: 11, color: 'var(--text3)' }}> · not active</span>}
              {live && degen && ex?.last_week_champ && <span title="Last week's champ" style={{ marginLeft: 6, fontSize: 13 }}>👑</span>}
              {live && degen && ex?.streak >= 2 && (
                <span title="Days in a row" style={{ marginLeft: 6, fontSize: 12, color: 'var(--amber)' }}>🔥{ex.streak}</span>
              )}
              {live && !degen && rank && ex?.dry_days >= 2 && (
                <span title="Days dry" style={{ marginLeft: 6, fontSize: 12, color: 'var(--green)' }}>🌿{ex.dry_days}</span>
              )}
            </span>
            <span title={live && ex?.over_limit ? 'Over their limit' : undefined} style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 900, color: live && ex?.over_limit ? 'var(--red)' : 'var(--gold)' }}>{r.total}</span>
          </div>
        )
      })}
      {!isHof && !isBadges && ranked && (expanded || hiddenCount > 0) && (
        <button onClick={() => setExpanded(e => !e)} style={{ ...secondaryBtn, marginTop: 2, padding: '9px', fontSize: 13 }}>
          {expanded ? 'Show less' : `${degen ? 'Show the lightweights' : 'Show the degenerates'} (${hiddenCount} more)`}
        </button>
      )}
      {live && rows && <div style={{ ...muted, fontSize: 11, textAlign: 'center', marginTop: 8 }}>Tap a name to see their day</div>}
      {picked && live && (
        <PlayerCard row={picked} isMe={picked.user_id === userId} tonight={cached(tonightKey)} failed={tonightFailed} ex={extras[picked.user_id]} degen={degen} onClose={() => setPicked(null)} />
      )}
    </div>
  )
}

function SignedIn({ sync, setDrinks, drinks, limit }) {
  const { userId, status } = sync
  const profileKey = `profile:${userId}`
  const [profile, setProfile] = useState(() => boardCache.get(profileKey))
  const [reloadKey, setReloadKey] = useState(0)
  const [showSettings, setShowSettings] = useState(false)
  // Admin view only shows for accounts on the server's admins list. Asked once per account per
  // phone (remembered after that), and only a couple of seconds after the Board has loaded so it
  // never competes with it. The server still checks the list on every admin data request.
  // Kept outside the Board's capped cache so it's never pushed out and re-asked.
  const adminKey = `sip_admin:${userId}`
  const [isAdmin, setIsAdmin] = useState(() => { try { return localStorage.getItem(adminKey) === 'yes' } catch { return false } })
  useEffect(() => {
    try { if (localStorage.getItem(adminKey)) return } catch { return }
    let cancelled = false
    const t = setTimeout(() => {
      withFreshAuth(() => supabase.rpc('is_admin')).then(({ data, error }) => {
        if (cancelled || error) return
        setIsAdmin(data === true)
        try { localStorage.setItem(adminKey, data === true ? 'yes' : 'no') } catch { /* asks again next time */ }
      })
    }, 2500)
    return () => { cancelled = true; clearTimeout(t) }
  }, [adminKey])
  const [error, setError] = useState(null)
  const backup = readPresyncBackup()

  useEffect(() => {
    let cancelled = false
    withFreshAuth(() => supabase.from('profiles').select('display_name').eq('id', userId).maybeSingle()).then(({ data, error }) => {
      if (cancelled) return
      if (error) setError(error.message)
      else { setProfile(data); boardCache.set(profileKey, data) }
    })
    return () => { cancelled = true }
  }, [userId, profileKey, reloadKey])

  const reload = () => setReloadKey(k => k + 1)

  const deleteEverything = async () => {
    if (!window.confirm('Permanently delete your synced drinks and profile from the server and leave the leaderboard? Drinks on this device are kept.')) return
    try { await deleteCloudData(userId) } catch (e) { setError(e.message) }
  }

  const restoreBackup = async () => {
    if (!window.confirm(`Restore this device to its ${backup.drinks.length} drinks from before the first sync (${format(new Date(backup.savedAt), 'MMM d, yyyy')})? This signs you out.`)) return
    await supabase.auth.signOut()
    forgetDeviceLink()
    setDrinks(backup.drinks)
  }

  const clearDeviceForAccount = () => {
    if (!window.confirm('Remove the drinks on this device (they belong to another account) and use this account instead?')) return
    forgetDeviceLink()
    setDrinks([])
  }

  if (status.ownerMismatch) {
    return (
      <div style={card}>
        <div style={label}>Different account</div>
        <p style={{ ...muted, marginBottom: 14 }}>The drinks on this device were synced to another account, so they won't be mixed into this one. Sign out to keep them, or clear this device to use this account.</p>
        <button onClick={() => supabase.auth.signOut()} style={{ ...secondaryBtn, marginBottom: 10 }}>Sign out</button>
        <button onClick={clearDeviceForAccount} style={dangerBtn}>Clear this device & continue</button>
      </div>
    )
  }

  // The Board loads alongside the profile rather than waiting for it; only a brand-new account
  // (no display name yet) is sent to pick one first.
  if (profile === null) return <DisplayNameForm userId={userId} onSaved={() => reload()} />

  const syncLine = status.state === 'syncing' ? 'Syncing…'
    : status.state === 'error' ? `Sync failed: ${status.error}`
    : status.lastSynced ? `Synced ${format(status.lastSynced, 'h:mm a')}` : 'Not synced yet'

  return (
    <>
      <Board userId={userId} lastSynced={status.lastSynced} drinks={drinks} limit={limit} />
      {isAdmin && <AdminView />}

      <div style={card}>
        <div style={label}>Account</div>
        <div style={{ ...muted, marginBottom: 4 }}>Signed in as <strong>{profile ? profile.display_name : '…'}</strong></div>
        <div style={{ ...muted, marginBottom: 14, color: status.state === 'error' ? 'var(--red)' : 'var(--text3)' }}>{syncLine}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button onClick={() => supabase.auth.signOut()} style={secondaryBtn}>Sign out</button>
          <button onClick={() => setShowSettings(s => !s)} style={{ background: 'none', border: 'none', color: 'var(--text3)', fontSize: 12, cursor: 'pointer', padding: '4px 0' }}>
            {showSettings ? 'Hide account settings ▴' : 'Account settings ▾'}
          </button>
          {showSettings && (
            <>
              <button onClick={sync.syncNow} style={secondaryBtn}>Sync now</button>
              <ChangePassword />
              {backup && <button onClick={restoreBackup} style={secondaryBtn}>Restore pre-sync backup</button>}
              <button onClick={deleteEverything} style={dangerBtn}>Delete my cloud data</button>
            </>
          )}
        </div>
        {error && <div style={errorText}>{error}</div>}
      </div>
    </>
  )
}

export default function LeaderboardScreen({ sync, setDrinks, drinks, settings }) {
  const limit = settings.weeklyLimit
  return (
    <div style={{ padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: 24 }} className="fade-up">
      {sync.enabled && sync.session ? (
        <SignedIn key={sync.userId} sync={sync} setDrinks={setDrinks} drinks={drinks} limit={limit} />
      ) : (
        <>
          {sync.enabled ? <SignIn /> : <div style={{ ...card, ...muted }}>Leaderboard isn't configured for this build.</div>}
          {/* Badges are personal and calculated on the phone, so they work signed out too. */}
          <div style={card}>
            <div style={label}>Your badges</div>
            <BadgesView drinks={drinks} limit={limit} kingWeeks={null} />
          </div>
        </>
      )}
    </div>
  )
}
